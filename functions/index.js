const { randomBytes, scryptSync, timingSafeEqual } = require("node:crypto");
const { initializeApp } = require("firebase-admin/app");
const { FieldValue, getFirestore } = require("firebase-admin/firestore");
const { setGlobalOptions } = require("firebase-functions/v2");
const { HttpsError, onCall } = require("firebase-functions/v2/https");

setGlobalOptions({
  region: "asia-northeast1",
  maxInstances: 3,
});

initializeApp();

const db = getFirestore();
const BOARD_ID = "default";
const MIN_OWNER_PASSWORD_LENGTH = 12;
const MAX_OWNER_PASSWORD_LENGTH = 128;
const boardRef = db.collection("boards").doc(BOARD_ID);
const credentialsRef = boardRef.collection("private").doc("credentials");
const metadataRef = boardRef.collection("metadata").doc("state");

function requireAuthenticated(request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "ボードの認証が必要です。");
  }
}

function validateJoinPassword(password) {
  if (typeof password !== "string" || !/^[0-9]{6}$/.test(password)) {
    throw new HttpsError(
      "invalid-argument",
      "参加パスワードは6桁の数字で設定してください。"
    );
  }
  return password;
}

function validateOwnerPassword(password) {
  if (typeof password !== "string" ||
      password.length < MIN_OWNER_PASSWORD_LENGTH ||
      password.length > MAX_OWNER_PASSWORD_LENGTH) {
    throw new HttpsError(
      "invalid-argument",
      "作成者用パスワードは12文字以上128文字以内で設定してください。"
    );
  }
  return password;
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, credential) {
  if (!credential || typeof credential.salt !== "string" ||
      typeof credential.hash !== "string") {
    return false;
  }
  const expected = Buffer.from(credential.hash, "hex");
  const actual = Buffer.from(scryptSync(password, credential.salt, 64).toString("hex"), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

exports.createBoard = onCall(async (request) => {
  requireAuthenticated(request);
  const joinPassword = validateJoinPassword(request.data?.joinPassword);
  const ownerPassword = validateOwnerPassword(request.data?.ownerPassword);
  if (joinPassword === ownerPassword) {
    throw new HttpsError("invalid-argument", "参加用と作成者用には別のパスワードを設定してください。");
  }

  const memberRef = boardRef.collection("members").doc(request.auth.uid);
  const joinCredential = hashPassword(joinPassword);
  const ownerCredential = hashPassword(ownerPassword);

  try {
    await db.runTransaction(async (transaction) => {
      const boardSnapshot = await transaction.get(boardRef);
      if (boardSnapshot.exists) {
        throw new HttpsError("already-exists", "このサイトの共有ボードはすでに作成されています。");
      }
      transaction.create(boardRef, { createdAt: FieldValue.serverTimestamp() });
      transaction.create(credentialsRef, {
        join: joinCredential,
        owner: ownerCredential,
      });
      transaction.create(memberRef, {
        active: true,
        role: "owner",
        joinedAt: FieldValue.serverTimestamp(),
      });
      transaction.create(metadataRef, { initialized: false });
    });
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }
    throw new HttpsError("internal", "ボードを作成できませんでした。");
  }

  return { boardId: BOARD_ID, role: "owner" };
});

exports.joinBoard = onCall(async (request) => {
  requireAuthenticated(request);
  const joinPassword = validateJoinPassword(request.data?.joinPassword);
  const ownerPassword = request.data?.ownerPassword;
  if (ownerPassword !== undefined && ownerPassword !== "") {
    validateOwnerPassword(ownerPassword);
  }

  const ownerPasswordProvided = typeof ownerPassword === "string" && ownerPassword.length > 0;
  const memberRef = boardRef.collection("members").doc(request.auth.uid);
  try {
    const role = await db.runTransaction(async (transaction) => {
      const [currentBoard, currentCredentials, currentMember] = await Promise.all([
        transaction.get(boardRef),
        transaction.get(credentialsRef),
        transaction.get(memberRef),
      ]);
      if (!currentBoard.exists || !currentCredentials.exists) {
        throw new HttpsError("not-found", "参加できるボードがありません。");
      }
      const credentials = currentCredentials.data();
      if (!verifyPassword(joinPassword, credentials.join)) {
        throw new HttpsError("permission-denied", "参加パスワードを確認してください。");
      }
      const isOwner = ownerPasswordProvided &&
        verifyPassword(ownerPassword, credentials.owner);
      if (ownerPasswordProvided && !isOwner) {
        throw new HttpsError("permission-denied", "作成者用パスワードを確認してください。");
      }
      const existingRole = currentMember.exists && currentMember.data().active
        ? currentMember.data().role
        : null;
      const memberRole = isOwner || existingRole === "owner" ? "owner" : "member";
      transaction.set(memberRef, {
        active: true,
        role: memberRole,
        joinedAt: currentMember.exists
          ? currentMember.data().joinedAt
          : FieldValue.serverTimestamp(),
        lastJoinedAt: FieldValue.serverTimestamp(),
      });
      return memberRole;
    });
    return { boardId: BOARD_ID, role };
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }
    throw new HttpsError("internal", "ボードに参加できませんでした。");
  }
});

exports.leaveBoard = onCall(async (request) => {
  requireAuthenticated(request);
  const memberRef = boardRef.collection("members").doc(request.auth.uid);
  await memberRef.delete();
  return { left: true };
});

exports.deleteBoard = onCall(async (request) => {
  requireAuthenticated(request);
  const ownerPassword = validateOwnerPassword(request.data?.ownerPassword);
  const credentialsSnapshot = await credentialsRef.get();
  if (!credentialsSnapshot.exists ||
      !verifyPassword(ownerPassword, credentialsSnapshot.data().owner)) {
    throw new HttpsError("permission-denied", "作成者用パスワードを確認してください。");
  }

  const boardSnapshot = await boardRef.get();
  if (!boardSnapshot.exists) {
    throw new HttpsError("not-found", "削除するボードがありません。");
  }

  await db.recursiveDelete(boardRef);
  return { deleted: true };
});

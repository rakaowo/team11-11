const STORAGE_KEY = "team11.tasks";
const ASSIGNEE_STORAGE_KEY = "team11.assignees";
const BOARD_STORAGE_KEY = "team11.boardId";
const BOARD_ID = "default";
const TASK_STATUSES = [
  { value: "not-started", label: "未着手" },
  { value: "in-progress", label: "作業中" },
  { value: "completed", label: "完了" },
];
const taskDateFormatter = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const taskDeadlineFormatter = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "UTC",
});

const form = document.querySelector("#task-form");
const createBoardForm = document.querySelector("#create-board-form");
const joinBoardForm = document.querySelector("#join-board-form");
const createJoinPasswordInput = document.querySelector("#create-join-password");
const createOwnerPasswordInput = document.querySelector("#create-owner-password");
const createOwnerPasswordConfirmInput = document.querySelector("#create-owner-password-confirm");
const joinBoardPasswordInput = document.querySelector("#join-board-password");
const joinOwnerPasswordInput = document.querySelector("#join-owner-password");
const createBoardSubmitButton = createBoardForm?.querySelector('button[type="submit"]');
const joinBoardSubmitButton = joinBoardForm?.querySelector('button[type="submit"]');
const leaveBoardButton = document.querySelector("#leave-board-button");
const deleteBoardButton = document.querySelector("#delete-board-button");
const deleteBoardPasswordInput = document.querySelector("#delete-board-password");
const confirmLeaveBoardButton = document.querySelector("#confirm-leave-board-button");
const cancelLeaveBoardButton = document.querySelector("#cancel-leave-board-button");
const confirmDeleteBoardButton = document.querySelector("#confirm-delete-board-button");
const cancelDeleteBoardButton = document.querySelector("#cancel-delete-board-button");
const leaveBoardDialog = document.querySelector("#leave-board-dialog");
const deleteBoardDialog = document.querySelector("#delete-board-dialog");
const accountActions = document.querySelector("#account-actions");
const boardMemberLabel = document.querySelector("#board-member-label");
const leaveBoardMessage = document.querySelector("#leave-board-message");
const deleteBoardMessage = document.querySelector("#delete-board-message");
const nameInput = document.querySelector("#task-name");
const descriptionInput = document.querySelector("#task-description");
const deadlineInput = document.querySelector("#task-deadline");
const statusInput = document.querySelector("#task-status");
const assigneeNameInput = document.querySelector("#assignee-name");
const addAssigneeButton = document.querySelector("#add-assignee-button");
const assigneeOptions = document.querySelector("#assignee-options");
const selectedAssigneesContainer = document.querySelector("#selected-assignees");
const assigneeEmptyState = document.querySelector("#assignee-empty-state");
const submitButton = document.querySelector("#submit-button");
const deleteTaskButton = document.querySelector("#delete-task-button");
const message = document.querySelector("#form-message, #board-message, #login-message");
const taskCount = document.querySelector("#task-count");
const completionRate = document.querySelector("#completion-rate");
const completionProgress = document.querySelector("#completion-progress");
const averageProgressRate = document.querySelector("#average-progress-rate");
const averageProgressBar = document.querySelector("#average-progress-bar");
const taskProgressInput = document.querySelector("#task-progress");
const emptyState = document.querySelector("#empty-state");
const taskColumns = [...document.querySelectorAll(".task-column")];
const taskSearchName = document.querySelector("#task-search-name");
const taskSearchAssignee = document.querySelector("#task-search-assignee");
const clearTaskSearch = document.querySelector("#clear-task-search");
const searchResult = document.querySelector("#search-result");
const taskTemplate = document.querySelector("#task-template");
const deleteConfirmDialog = document.querySelector("#delete-confirm-dialog");
const deleteDialogDescription = document.querySelector("#delete-dialog-description");
const cancelDeleteButton = document.querySelector("#cancel-delete-button");
const confirmDeleteButton = document.querySelector("#confirm-delete-button");
const migrationDialog = document.querySelector("#migration-dialog");
const confirmMigrationButton = document.querySelector("#confirm-migration-button");
const skipMigrationButton = document.querySelector("#skip-migration-button");

const isEditPage = form?.dataset.formMode === "edit";
const isCreatePage = form !== null && !isEditPage;
const isFormPage = form !== null;
const isBoardPage = taskColumns.length > 0;
const isLoginPage = createBoardForm !== null && joinBoardForm !== null;
let storedBoardId = null;
let boardStorageError = null;
try {
  storedBoardId = window.localStorage.getItem(BOARD_STORAGE_KEY);
} catch (error) {
  boardStorageError = new Error(`この端末に参加状態を保存できません: ${error.message}`, { cause: error });
}
const hasStoredBoard = storedBoardId === BOARD_ID;
let db = null;
let auth = null;
let callableFunctions = null;
let firebaseInitializationError = null;
try {
  if (boardStorageError) {
    throw boardStorageError;
  }
  if (!window.firebase?.auth || !window.firebase?.firestore ||
      !window.firebase?.functions || !window.firebaseConfig ||
      Object.values(window.firebaseConfig).some((value) =>
        typeof value !== "string" || !value || value.startsWith("YOUR_")
      )) {
    throw new Error("Firebase 設定がありません。README の手順で firebase-config.js を設定してください。");
  }
  const firebaseApp = window.firebase.apps.length > 0
    ? window.firebase.app()
    : window.firebase.initializeApp(window.firebaseConfig);
  db = firebaseApp.firestore();
  auth = firebaseApp.auth();
  callableFunctions = firebaseApp.functions("asia-northeast1");
} catch (error) {
  firebaseInitializationError = error;
}
const boardRef = db && hasStoredBoard
  ? db.collection("boards").doc(BOARD_ID)
  : null;
const tasksRef = boardRef?.collection("tasks") ?? null;
const assigneesRef = boardRef?.collection("metadata").doc("assignees") ?? null;
const boardMetadataRef = boardRef?.collection("metadata").doc("state") ?? null;
const membersRef = boardRef?.collection("members") ?? null;

const TASK_TEMPLATES = {
  feature: {
    name: "新機能を追加する",
    description: "目的:\n対象範囲:\n実装内容:\n完了条件:",
  },
  bugfix: {
    name: "不具合を修正する",
    description: "再現手順:\n期待する動作:\n発生している問題:\n確認方法:",
  },
  review: {
    name: "レビュー対応を行う",
    description: "対象:\n指摘内容:\n対応方針:\n確認事項:",
  },
  document: {
    name: "ドキュメントを作成する",
    description: "作成対象:\n記載内容:\n対象読者:\n公開・共有方法:",
  },
};

// 課題を一意に識別する ID を生成する
function createTaskId(usedIds = new Set()) {
  let candidate = "";
  do {
    if (typeof window.crypto?.randomUUID === "function") {
      candidate = window.crypto.randomUUID();
    } else {
      candidate = `task-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
  } while (!candidate || usedIds.has(candidate));
  usedIds.add(candidate);
  return candidate;
}

function isValidDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 10) === value;
}

function getLocalDateString(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDeadlineStatus(deadline, status) {
  if (!deadline || status === "completed") {
    return null;
  }

  const deadlineDay = Date.parse(`${deadline}T00:00:00.000Z`) / 86400000;
  const todayDay = Date.parse(`${getLocalDateString()}T00:00:00.000Z`) / 86400000;
  const daysRemaining = deadlineDay - todayDay;

  if (daysRemaining < 0) {
    return { label: "期限切れ", className: "deadline-status deadline-status--overdue" };
  }
  if (daysRemaining === 0) {
    return { label: "本日締切", className: "deadline-status deadline-status--today" };
  }
  if (daysRemaining === 1) {
    return { label: "明日締切", className: "deadline-status deadline-status--tomorrow" };
  }
  return null;
}

function isValidProgress(value) {
  return Number.isInteger(value) && value >= 0 && value <= 100 && value % 10 === 0;
}

function normalizeTask(task) {
  const status = task.status ?? "not-started";
  let progress = task.progress ?? (status === "completed" ? 100 : 0);
  if (status === "completed" || progress === 100) {
    progress = 100;
  }
  return {
    ...task,
    status: progress === 100 ? "completed" : status,
    progress,
    assignees: task.assignees ?? [],
  };
}

function readLocalTasks() {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === null) {
    return [];
  }

  let savedTasks;
  try {
    savedTasks = JSON.parse(saved);
  } catch (error) {
    throw new Error("保存済みの課題データを読み取れません。ブラウザーの保存データを確認してください。", { cause: error });
  }

  if (!Array.isArray(savedTasks) || !savedTasks.every((task) =>
    task &&
    (task.id === undefined || (typeof task.id === "string" && task.id.trim().length > 0)) &&
    typeof task.name === "string" &&
    typeof task.description === "string" &&
    typeof task.createdAt === "string" &&
    !Number.isNaN(Date.parse(task.createdAt)) &&
    (task.deadline === undefined || isValidDateOnly(task.deadline)) &&
    (task.assignees === undefined ||
      (Array.isArray(task.assignees) &&
        task.assignees.every((assignee) => typeof assignee === "string"))) &&
    (task.status === undefined ||
      TASK_STATUSES.some((status) => status.value === task.status)) &&
    (task.progress === undefined || isValidProgress(task.progress))
  )) {
    throw new Error("保存済みの課題データの形式が正しくありません。");
  }

  const usedIds = new Set();
  let needsPersist = false;
  const normalizedTasks = savedTasks.map((task) => {
    let taskId = typeof task.id === "string" ? task.id.trim() : "";
    if (!taskId || usedIds.has(taskId)) {
      taskId = createTaskId(usedIds);
      needsPersist = true;
    } else {
      usedIds.add(taskId);
    }

    return normalizeTask({ ...task, id: taskId });
  });

  // 過去の id 未付与データに安定した id を永続化して編集・削除で参照できるようにする
  if (needsPersist) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizedTasks));
    } catch {
      // 保存領域不足時はメモリ上の正規化データで表示を継続する
    }
  }

  return normalizedTasks;
}

function readLocalAssignees() {
  const saved = window.localStorage.getItem(ASSIGNEE_STORAGE_KEY);
  if (saved === null) {
    return [];
  }

  let savedAssignees;
  try {
    savedAssignees = JSON.parse(saved);
  } catch (error) {
    throw new Error("保存済みの担当者を読み取れません。ブラウザーの保存データを確認してください。", { cause: error });
  }

  if (!Array.isArray(savedAssignees) ||
      !savedAssignees.every((assignee) =>
        typeof assignee === "string" &&
        assignee.length > 0 &&
        assignee === assignee.trim()
      ) ||
      new Set(savedAssignees).size !== savedAssignees.length
  ) {
    throw new Error("保存済みの担当者データの形式が正しくありません。");
  }

  return savedAssignees;
}

function showMessage(text, isError = false) {
  if (!message) {
    return;
  }
  message.textContent = text;
  message.classList.toggle("is-error", isError);
}

function renderSelectedAssignees(selectedAssignees) {
  selectedAssigneesContainer.replaceChildren();

  for (const assignee of selectedAssignees) {
    const chip = document.createElement("span");
    const name = document.createElement("span");
    const removeButton = document.createElement("button");

    chip.className = "selected-assignee";
    chip.setAttribute("role", "listitem");
    name.textContent = assignee;
    removeButton.className = "selected-assignee-remove";
    removeButton.type = "button";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", `「${assignee}」をこの課題の担当者から外す`);
    removeButton.addEventListener("click", () => {
      const checkbox = [...assigneeOptions.querySelectorAll('input[name="assignees"]')]
        .find((input) => input.value === assignee);
      if (!checkbox) {
        return;
      }
      checkbox.checked = false;
      const remainingSelections = new Set(
        [...assigneeOptions.querySelectorAll('input[name="assignees"]:checked')]
          .map((input) => input.value)
      );
      renderSelectedAssignees(remainingSelections);
      checkbox.focus();
      showMessage(`${assignee}さんの選択を解除しました。保存すると反映されます。`);
    });

    chip.append(name, removeButton);
    selectedAssigneesContainer.append(chip);
  }
}

function renderAssignees(initialSelected = null) {
  const selectedAssignees = initialSelected !== null
    ? new Set(initialSelected)
    : new Set(
        [...assigneeOptions.querySelectorAll('input[name="assignees"]:checked')]
          .map((input) => input.value)
      );
  assigneeOptions.replaceChildren();
  renderSelectedAssignees(selectedAssignees);

  for (const assignee of assignees) {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    const name = document.createElement("span");

    label.className = "assignee-option";
    checkbox.type = "checkbox";
    checkbox.name = "assignees";
    checkbox.value = assignee;
    checkbox.checked = selectedAssignees.has(assignee);
    checkbox.addEventListener("change", () => {
      const currentSelections = new Set(
        [...assigneeOptions.querySelectorAll('input[name="assignees"]:checked')]
          .map((input) => input.value)
      );
      renderSelectedAssignees(currentSelections);
    });
    name.textContent = assignee;
    label.append(checkbox, name);
    assigneeOptions.append(label);
  }

  assigneeEmptyState.hidden = assignees.length > 0;
}

let tasks = [];
let assignees = [];
let editingTask = null;
let pendingDeleteTask = null;
let deleteDialogTrigger = null;
let boardInitialized = false;
let tasksSnapshotLoaded = false;
let metadataSnapshotLoaded = false;
let migrationPromptShown = false;
let localMigrationData = null;

function validateRemoteTask(task) {
  if (!task || typeof task.name !== "string" ||
      typeof task.description !== "string" ||
      typeof task.createdAt !== "string" ||
      Number.isNaN(Date.parse(task.createdAt)) ||
      (task.deadline !== undefined && !isValidDateOnly(task.deadline)) ||
      (task.assignees !== undefined &&
        (!Array.isArray(task.assignees) ||
          !task.assignees.every((assignee) => typeof assignee === "string"))) ||
      (task.status !== undefined &&
        !TASK_STATUSES.some((status) => status.value === task.status)) ||
      (task.progress !== undefined && !isValidProgress(task.progress))) {
    throw new Error("共有課題データの形式が正しくありません。");
  }
  return normalizeTask(task);
}

function parseRemoteAssignees(snapshot) {
  if (!snapshot.exists) {
    return [];
  }
  const names = snapshot.data().names;
  if (!Array.isArray(names) ||
      !names.every((name) => typeof name === "string" && name.length > 0) ||
      new Set(names).size !== names.length) {
    throw new Error("共有担当者データの形式が正しくありません。");
  }
  return names;
}

async function loadFormData() {
  const assigneeSnapshot = await assigneesRef.get();
  assignees = parseRemoteAssignees(assigneeSnapshot);

  if (isEditPage) {
    const editTaskId = new URLSearchParams(window.location.search).get("id");
    const taskSnapshot = editTaskId ? await tasksRef.doc(editTaskId).get() : null;
    editingTask = taskSnapshot?.exists
      ? validateRemoteTask({ ...taskSnapshot.data(), id: taskSnapshot.id })
      : null;

    if (!editingTask) {
      renderAssignees();
      disableFormControls();
      showMessage("指定された課題が見つかりません。課題一覧から選択してください。", true);
      return;
    }

    const initialSelectedAssignees = [];
    for (const existingAssignee of editingTask.assignees) {
      const normalizedAssignee = existingAssignee.trim();
      if (!normalizedAssignee) {
        continue;
      }
      initialSelectedAssignees.push(normalizedAssignee);
      if (!assignees.includes(normalizedAssignee)) {
        assignees.push(normalizedAssignee);
      }
    }
    renderAssignees(initialSelectedAssignees);
    nameInput.value = editingTask.name;
    descriptionInput.value = editingTask.description;
    deadlineInput.value = editingTask.deadline ?? "";
    statusInput.value = editingTask.status;
    taskProgressInput.value = String(editingTask.progress);
  } else {
    renderAssignees();
  }
}

function handleBoardReadError(error, messageText) {
  if (error.code === "permission-denied" || error.code === "not-found") {
    clearStoredBoardId();
    window.location.replace("login.html");
    return;
  }
  showMessage(`${messageText}: ${error.message}`, true);
}

async function initializeBoardPage() {
  tasksRef.onSnapshot((snapshot) => {
    try {
      tasks = snapshot.docs.map((document) =>
        validateRemoteTask({ ...document.data(), id: document.id })
      );
      tasksSnapshotLoaded = true;
      renderTasks();
      maybeOfferMigration();
    } catch (error) {
      showMessage(error.message, true);
    }
  }, (error) => handleBoardReadError(error, "共有課題を読み込めませんでした"));

  assigneesRef.onSnapshot((snapshot) => {
    try {
      assignees = parseRemoteAssignees(snapshot);
      renderTasks();
    } catch (error) {
      showMessage(error.message, true);
    }
  }, (error) => handleBoardReadError(error, "共有担当者を読み込めませんでした"));

  boardMetadataRef.onSnapshot((snapshot) => {
    boardInitialized = snapshot.exists && snapshot.data().initialized === true;
    metadataSnapshotLoaded = true;
    maybeOfferMigration();
  }, (error) => handleBoardReadError(error, "共有ボードの状態を読み込めませんでした"));

  taskSearchName.addEventListener("change", renderTasks);
  taskSearchAssignee.addEventListener("change", renderTasks);
  clearTaskSearch.addEventListener("click", () => {
    taskSearchName.value = "";
    taskSearchAssignee.value = "";
    renderTasks();
    taskSearchName.focus();
  });

  const searchParams = new URLSearchParams(window.location.search);
  if (searchParams.get("created") === "1") {
    showMessage("課題を登録しました。");
    window.history.replaceState(null, "", window.location.pathname);
  } else if (searchParams.get("updated") === "1") {
    showMessage("課題を更新しました。");
    window.history.replaceState(null, "", window.location.pathname);
  } else if (searchParams.get("deleted") === "1") {
    showMessage("課題を削除しました。");
    window.history.replaceState(null, "", window.location.pathname);
  }
}

function maybeOfferMigration() {
  if (!tasksSnapshotLoaded || !metadataSnapshotLoaded || boardInitialized ||
      migrationPromptShown) {
    return;
  }
  if (tasks.length > 0) {
    migrationPromptShown = true;
    void initializeSharedBoard(false);
    return;
  }

  try {
    localMigrationData = {
      tasks: readLocalTasks(),
      assignees: readLocalAssignees(),
    };
  } catch (error) {
    migrationPromptShown = true;
    showMessage(error.message, true);
    return;
  }

  migrationPromptShown = true;
  if (localMigrationData.tasks.length === 0 && localMigrationData.assignees.length === 0) {
    void initializeSharedBoard(false);
    return;
  }
  migrationDialog?.showModal();
  confirmMigrationButton?.focus();
}

async function initializeSharedBoard(importLocalData) {
  if (!boardMetadataRef || !tasksRef) {
    showMessage("Firebase に接続できません。設定を確認してください。", true);
    return;
  }

  const data = importLocalData ? localMigrationData : { tasks: [], assignees: [] };
  if (data.tasks.length > 498) {
    showMessage("一度に移行できる課題は498件までです。課題数を減らしてから再試行してください。", true);
    migrationPromptShown = false;
    return;
  }

  try {
    const initialized = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(boardMetadataRef);
      if (snapshot.exists && snapshot.data().initialized === true) {
        return false;
      }
      for (const task of data.tasks) {
        transaction.set(tasksRef.doc(task.id), task);
      }
      if (data.assignees.length > 0) {
        transaction.set(assigneesRef, { names: data.assignees });
      }
      transaction.set(boardMetadataRef, {
        initialized: true,
        initializedAt: new Date().toISOString(),
      });
      return true;
    });

    if (migrationDialog?.open) {
      migrationDialog.close();
    }
    if (!initialized) {
      showMessage("別の利用者が共有ボードを開始しました。最新の内容を表示しています。");
    } else if (importLocalData) {
      showMessage("この端末の既存データを共有ボードへ移行しました。");
    }
  } catch (error) {
    if (migrationDialog?.open) {
      migrationDialog.close();
    }
    showMessage(`共有ボードを初期化できませんでした: ${error.message}`, true);
    migrationPromptShown = false;
  }
}

async function saveTask(task) {
  const batch = db.batch();
  batch.set(tasksRef.doc(task.id), task);
  batch.set(boardMetadataRef, {
    initialized: true,
    initializedAt: new Date().toISOString(),
  }, { merge: true });
  await batch.commit();
}

async function saveAssignee(assignee) {
  const batch = db.batch();
  batch.set(assigneesRef, {
    names: window.firebase.firestore.FieldValue.arrayUnion(assignee),
  }, { merge: true });
  batch.set(boardMetadataRef, {
    initialized: true,
    initializedAt: new Date().toISOString(),
  }, { merge: true });
  await batch.commit();
}

function filterTasks(taskList, nameQuery, assigneeQuery) {
  return taskList.filter((task) => {
    const nameMatches = !nameQuery || task.name === nameQuery;
    const assigneeMatches = !assigneeQuery ||
      task.assignees.length === 0 ||
      task.assignees.includes(assigneeQuery);
    return nameMatches && assigneeMatches;
  });
}

function sortTasksForColumn(taskList, status) {
  const sortedTasks = [...taskList];
  if (status === "completed") {
    return sortedTasks;
  }
  return sortedTasks.sort((first, second) => {
    if (!first.deadline && second.deadline) {
      return 1;
    }
    if (first.deadline && !second.deadline) {
      return -1;
    }
    if (first.deadline && second.deadline && first.deadline !== second.deadline) {
      return first.deadline.localeCompare(second.deadline);
    }
    return first.createdAt.localeCompare(second.createdAt);
  });
}

function calculateTaskMetrics(taskList) {
  if (taskList.length === 0) {
    return { completionPercentage: 0, averageProgress: 0 };
  }
  const completedCount = taskList.filter((task) => task.status === "completed").length;
  const totalProgress = taskList.reduce((total, task) => total + task.progress, 0);
  return {
    completionPercentage: Math.round((completedCount / taskList.length) * 100),
    averageProgress: Math.round(totalProgress / taskList.length),
  };
}

// 削除確認ダイアログを開き、対象課題を表示する
function openDeleteDialog(task, triggerElement = null) {
  if (!deleteConfirmDialog || !task) {
    return;
  }
  pendingDeleteTask = task;
  deleteDialogTrigger = triggerElement;
  if (deleteDialogDescription) {
    deleteDialogDescription.textContent = `「${task.name}」を削除します。この操作は取り消せません。`;
  }
  if (typeof deleteConfirmDialog.showModal === "function") {
    deleteConfirmDialog.showModal();
  } else {
    deleteConfirmDialog.open = true;
  }
  cancelDeleteButton?.focus();
}

// 削除確認ダイアログを閉じ、必要に応じて元のボタンへフォーカスを戻す
function closeDeleteDialog({ restoreFocus = true } = {}) {
  const trigger = deleteDialogTrigger;
  pendingDeleteTask = null;
  deleteDialogTrigger = null;
  if (deleteConfirmDialog?.open) {
    if (typeof deleteConfirmDialog.close === "function") {
      deleteConfirmDialog.close();
    } else {
      deleteConfirmDialog.open = false;
    }
  }
  if (restoreFocus && trigger) {
    trigger.focus();
  }
}

// 削除確認ダイアログで確定された課題を削除する
async function confirmDeleteTask() {
  if (!pendingDeleteTask) {
    return;
  }

  const targetTask = pendingDeleteTask;
  try {
    await tasksRef.doc(targetTask.id).delete();
  } catch (error) {
    closeDeleteDialog();
    showMessage(`課題を削除できませんでした: ${error.message}`, true);
    return;
  }

  closeDeleteDialog({ restoreFocus: false });

  if (isEditPage) {
    window.location.href = "index.html?deleted=1";
    return;
  }

  renderTasks();
  showMessage(`「${targetTask.name}」を削除しました。`);
}

function renderTasks() {
  for (const column of taskColumns) {
    column.querySelector(".task-list").replaceChildren();
  }

  const taskNames = [...new Set(tasks.map((task) => task.name))];
  const assigneeNames = [...new Set([
    ...assignees,
    ...tasks.flatMap((task) => task.assignees),
  ])].sort((a, b) => a.localeCompare(b, "ja-JP"));
  updateSearchOptions(taskSearchName, taskNames, "すべての課題");
  updateSearchOptions(taskSearchAssignee, assigneeNames, "すべての担当者");

  const nameQuery = taskSearchName?.value ?? "";
  const assigneeQuery = taskSearchAssignee?.value ?? "";
  const filteredTasks = filterTasks(tasks, nameQuery, assigneeQuery);

  for (const column of taskColumns) {
    const columnTasks = sortTasksForColumn(
      filteredTasks.filter((task) => task.status === column.dataset.status),
      column.dataset.status
    );

    columnTasks.forEach((task) => {
    const taskIndex = tasks.findIndex((candidate) => candidate.id === task.id);
    const taskList = column.querySelector(".task-list");
    const item = document.createElement("li");
    const card = document.createElement("article");
    const title = document.createElement("h3");
    const description = document.createElement("p");
    const assigneeList = document.createElement("p");
    const deadline = task.deadline ? document.createElement("p") : null;
    const progress = document.createElement("div");
    const progressLabel = document.createElement("span");
    const progressBar = document.createElement("progress");
    const progressField = document.createElement("label");
    const progressSelectLabel = document.createElement("span");
    const progressSelect = document.createElement("select");
    const createdAt = document.createElement("p");
    const statusField = document.createElement("label");
    const statusLabel = document.createElement("span");
    const statusSelect = document.createElement("select");
    const actions = document.createElement("div");
    const editLink = document.createElement("a");
    const deleteButton = document.createElement("button");

    card.className = "task-card";
    title.textContent = task.name;
    description.className = "task-description";
    description.textContent = task.description.split(/\r\n|\r|\n/, 1)[0];
    description.title = task.description;
    assigneeList.className = "task-assignees";
    assigneeList.textContent = task.assignees.length
      ? `担当者: ${task.assignees.join("、")}`
      : "担当者: 未設定";
    progress.className = "task-progress";
    progressLabel.textContent = `課題進捗率: ${task.progress}%`;
    progressBar.max = 100;
    progressBar.value = task.progress;
    progressBar.setAttribute("aria-label", `${task.name}の進捗率`);
    progressField.className = "task-progress-control";
    progressSelectLabel.textContent = "進捗率";
    progressSelect.setAttribute("aria-label", `${task.name}の進捗率を変更`);
    progressSelect.dataset.taskId = task.id;
    for (let progressValue = 0; progressValue <= 100; progressValue += 10) {
      const option = document.createElement("option");
      option.value = String(progressValue);
      option.textContent = `${progressValue}%`;
      option.selected = progressValue === task.progress;
      progressSelect.append(option);
    }
    progressSelect.addEventListener("change", () =>
      updateTaskProgress(task, Number(progressSelect.value))
    );
    progressField.append(progressSelectLabel, progressSelect);
    progress.append(progressLabel, progressBar, progressField);
    if (deadline) {
      deadline.className = "task-deadline";
      deadline.append(document.createTextNode(
        `締切日: ${taskDeadlineFormatter.format(new Date(`${task.deadline}T00:00:00.000Z`))}`
      ));

      const deadlineStatus = getDeadlineStatus(task.deadline, task.status);
      if (deadlineStatus) {
        const statusBadge = document.createElement("span");
        statusBadge.className = deadlineStatus.className;
        statusBadge.textContent = deadlineStatus.label;
        deadline.append(statusBadge);
      }
    }
    createdAt.className = "task-created-at";
    createdAt.textContent = `追加日時: ${taskDateFormatter.format(new Date(task.createdAt))}`;
    statusField.className = "task-status";
    statusLabel.textContent = "進捗状況";
    statusSelect.dataset.taskIndex = String(taskIndex);
    statusSelect.dataset.taskId = task.id;

    for (const status of TASK_STATUSES) {
      const option = document.createElement("option");
      option.value = status.value;
      option.textContent = status.label;
      option.selected = status.value === task.status;
      statusSelect.append(option);
    }

    statusSelect.addEventListener("change", () => updateTaskStatus(task, taskIndex, statusSelect.value));
    statusField.append(statusLabel, statusSelect);

    actions.className = "task-actions";
    editLink.className = "task-edit-link";
    editLink.href = `edit.html?id=${encodeURIComponent(task.id)}`;
    editLink.textContent = "編集";
    editLink.setAttribute("aria-label", `「${task.name}」を編集`);

    deleteButton.className = "task-delete-button";
    deleteButton.type = "button";
    deleteButton.textContent = "削除";
    deleteButton.setAttribute("aria-label", `「${task.name}」を削除`);
    deleteButton.addEventListener("click", () => openDeleteDialog(task, deleteButton));

    actions.append(editLink, deleteButton);

    card.append(title, description, assigneeList);
    if (deadline) {
      card.append(deadline);
    }
    card.append(progress, createdAt, statusField, actions);
    item.append(card);
    taskList.append(item);
  });
  }

  for (const column of taskColumns) {
    const count = filteredTasks.filter((task) => task.status === column.dataset.status).length;
    column.querySelector(".task-column-count").textContent = String(count);
    const isSearchActive = Boolean(nameQuery || assigneeQuery);
    const emptyStateElement = column.querySelector(".column-empty-state");
    emptyStateElement.hidden = count > 0 || (tasks.length === 0 && !isSearchActive);
    emptyStateElement.textContent = isSearchActive
      ? "該当する課題はありません"
      : "課題はありません";
  }

  const isSearchActive = Boolean(nameQuery || assigneeQuery);
  taskCount.textContent = isSearchActive ? `${filteredTasks.length}/${tasks.length}` : String(tasks.length);
  taskCount.setAttribute(
    "aria-label",
    isSearchActive ? `検索結果 ${filteredTasks.length} 件、登録済み課題 ${tasks.length} 件` : `登録済み課題数 ${tasks.length}`
  );
  const { completionPercentage, averageProgress } = calculateTaskMetrics(tasks);
  completionRate.textContent = `${completionPercentage}%`;
  completionProgress.value = completionPercentage;
  averageProgressRate.textContent = `${averageProgress}%`;
  averageProgressBar.value = averageProgress;

  if (searchResult) {
    searchResult.textContent = isSearchActive
      ? `${filteredTasks.length}件が一致しました`
      : "";
  }

  if (tasks.length === 0) {
    emptyState.hidden = false;
    emptyState.querySelector("span:last-child").innerHTML =
      "登録された課題はまだありません。<br>「課題を追加」から最初の課題を登録しましょう。";
  } else if (isSearchActive && filteredTasks.length === 0) {
    emptyState.hidden = false;
    emptyState.querySelector("span:last-child").textContent =
      "検索条件に一致する課題はありません。";
  } else {
    emptyState.hidden = true;
  }
}

function updateSearchOptions(select, values, placeholder) {
  if (!select) {
    return;
  }

  const selectedValue = select.value;
  const placeholderOption = document.createElement("option");
  placeholderOption.value = "";
  placeholderOption.textContent = placeholder;
  select.replaceChildren(placeholderOption);

  for (const value of values) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  }

  select.value = values.includes(selectedValue) ? selectedValue : "";
}

async function updateTaskProgress(task, progress) {
  if (!isValidProgress(progress)) {
    showMessage("進捗率は10％単位で選択してください。", true);
    renderTasks();
    return;
  }

  const status = progress === 100
    ? "completed"
    : task.status === "completed" ? "in-progress" : task.status;
  const updatedTask = { ...task, progress, status };
  try {
    await saveTask(updatedTask);
  } catch (error) {
    showMessage(`進捗率を保存できませんでした: ${error.message}`, true);
    renderTasks();
    return;
  }

  tasks = tasks.map((candidate) =>
    candidate.id === task.id ? updatedTask : candidate
  );
  renderTasks();
  [...document.querySelectorAll(".task-progress-control select")]
    .find((control) => control.dataset.taskId === task.id)
    ?.focus();
  if (status !== task.status) {
    const label = TASK_STATUSES.find((candidate) => candidate.value === status).label;
    showMessage(`「${task.name}」の進捗率を${progress}%にし、進捗状況を「${label}」に変更しました。`);
  } else {
    showMessage(`「${task.name}」の進捗率を${progress}%に更新しました。`);
  }
}

async function updateTaskStatus(task, taskIndex, status) {
  if (!TASK_STATUSES.some((candidate) => candidate.value === status)) {
    showMessage("進捗状況を更新できませんでした。", true);
    renderTasks();
    return;
  }

  const updatedTask = {
    ...task,
    status,
    progress: status === "completed" ? 100 : task.progress === 100 ? 90 : task.progress,
  };
  try {
    await saveTask(updatedTask);
  } catch (error) {
    showMessage(`進捗状況を保存できませんでした: ${error.message}`, true);
    renderTasks();
    return;
  }

  tasks = tasks.map((candidate) =>
    candidate.id === task.id ? updatedTask : candidate
  );
  renderTasks();
  const label = TASK_STATUSES.find((candidate) => candidate.value === status).label;
  showMessage(`「${task.name}」を「${label}」に変更しました。該当の一覧へ移動しました。`);
  document.querySelector(`[data-task-id="${task.id}"], [data-task-index="${taskIndex}"]`)?.focus();
}

// 対象課題が見つからない場合やデータ破損時にフォーム操作を無効化する
function disableFormControls() {
  for (const control of [
    nameInput,
    descriptionInput,
    deadlineInput,
    statusInput,
    taskProgressInput,
    assigneeNameInput,
    addAssigneeButton,
    submitButton,
    deleteTaskButton,
  ]) {
    if (control) {
      control.disabled = true;
    }
  }
}

function disableBoardEntryControls() {
  for (const control of [
    createJoinPasswordInput,
    createOwnerPasswordInput,
    createOwnerPasswordConfirmInput,
    joinBoardPasswordInput,
    joinOwnerPasswordInput,
    createBoardSubmitButton,
    joinBoardSubmitButton,
  ]) {
    if (control) {
      control.disabled = true;
    }
  }
}

let anonymousSignInPromise = null;

async function ensureAnonymousUser() {
  if (auth.currentUser) {
    return auth.currentUser;
  }
  if (!anonymousSignInPromise) {
    anonymousSignInPromise = auth.signInAnonymously();
  }
  try {
    const credential = await anonymousSignInPromise;
    return credential.user;
  } finally {
    anonymousSignInPromise = null;
  }
}

function showCallableError(error, verb) {
  showMessage(`${verb}できませんでした: ${error.message}`, true);
}

function isValidJoinPassword(password) {
  return /^[0-9]{6}$/.test(password);
}

function isValidOwnerPassword(password) {
  return password.length >= 12 && password.length <= 128;
}

async function invokeBoardFunction(functionName, payload) {
  await ensureAnonymousUser();
  const result = await callableFunctions.httpsCallable(functionName)(payload);
  return result.data;
}

function persistBoardId(boardId) {
  try {
    window.localStorage.setItem(BOARD_STORAGE_KEY, boardId);
    return true;
  } catch (error) {
    showMessage(`参加状態をこの端末に保存できませんでした: ${error.message}`, true);
    return false;
  }
}

function clearStoredBoardId() {
  try {
    window.localStorage.removeItem(BOARD_STORAGE_KEY);
    return true;
  } catch (error) {
    showMessage(`退出状態をこの端末に保存できませんでした: ${error.message}`, true);
    return false;
  }
}

function openDialog(dialog) {
  if (typeof dialog?.showModal === "function") {
    dialog.showModal();
  } else if (dialog) {
    dialog.open = true;
  }
}

function closeDialog(dialog) {
  if (!dialog?.open) {
    return;
  }
  if (typeof dialog.close === "function") {
    dialog.close();
  } else {
    dialog.open = false;
  }
}

if (createBoardForm) {
  createBoardForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage("");
    const joinPassword = createJoinPasswordInput.value;
    const ownerPassword = createOwnerPasswordInput.value;
    if (!isValidJoinPassword(joinPassword)) {
      showMessage("参加パスワードは6桁の数字で設定してください。", true);
      createJoinPasswordInput.focus();
      return;
    }
    if (!isValidOwnerPassword(ownerPassword)) {
      showMessage("作成者用パスワードは12〜128文字で設定してください。", true);
      createOwnerPasswordInput.focus();
      return;
    }
    if (ownerPassword !== createOwnerPasswordConfirmInput.value) {
      showMessage("作成者用パスワードが一致しません。", true);
      createOwnerPasswordConfirmInput.focus();
      return;
    }
    if (joinPassword === ownerPassword) {
      showMessage("参加用と作成者用には別のパスワードを設定してください。", true);
      createOwnerPasswordInput.focus();
      return;
    }

    createBoardSubmitButton.disabled = true;
    try {
      const result = await invokeBoardFunction("createBoard", {
        joinPassword,
        ownerPassword,
      });
      if (persistBoardId(result.boardId)) {
        window.location.replace("index.html");
      }
    } catch (error) {
      showCallableError(error, "ボードを作成");
    } finally {
      createBoardSubmitButton.disabled = false;
    }
  });
}

if (joinBoardForm) {
  joinBoardForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage("");
    if (!isValidJoinPassword(joinBoardPasswordInput.value)) {
      showMessage("参加パスワードは6桁の数字で入力してください。", true);
      joinBoardPasswordInput.focus();
      return;
    }
    if (joinOwnerPasswordInput.value &&
        !isValidOwnerPassword(joinOwnerPasswordInput.value)) {
      showMessage("作成者用パスワードは12〜128文字で入力してください。", true);
      joinOwnerPasswordInput.focus();
      return;
    }
    joinBoardSubmitButton.disabled = true;
    try {
      const result = await invokeBoardFunction("joinBoard", {
        joinPassword: joinBoardPasswordInput.value,
        ...(joinOwnerPasswordInput.value
          ? { ownerPassword: joinOwnerPasswordInput.value }
          : {}),
      });
      if (persistBoardId(result.boardId)) {
        window.location.replace("index.html");
      }
    } catch (error) {
      showCallableError(error, "ボードへの参加");
    } finally {
      joinBoardSubmitButton.disabled = false;
    }
  });
}

if (firebaseInitializationError) {
  showMessage(firebaseInitializationError.message, true);
  disableFormControls();
  disableBoardEntryControls();
} else if (isLoginPage) {
  auth.onAuthStateChanged(async (user) => {
    if (!user) {
      ensureAnonymousUser().catch((error) =>
        showMessage(`匿名認証を開始できませんでした: ${error.message}`, true)
      );
      return;
    }
    if (hasStoredBoard) {
      try {
        const memberSnapshot = await membersRef.doc(user.uid).get();
        if (memberSnapshot.exists && memberSnapshot.data().active === true) {
          window.location.replace("index.html");
          return;
        }
        clearStoredBoardId();
      } catch (error) {
        showMessage(`参加状態を確認できませんでした: ${error.message}`, true);
      }
    }
  }, (error) => showMessage(`認証状態を確認できませんでした: ${error.message}`, true));
} else if (!hasStoredBoard) {
  window.location.replace("login.html");
} else {
  auth.onAuthStateChanged(async (user) => {
    if (!user) {
      ensureAnonymousUser().catch((error) =>
        showMessage(`匿名認証を開始できませんでした: ${error.message}`, true)
      );
      return;
    }
    if (!membersRef) {
      return;
    }

    try {
      const memberSnapshot = await membersRef.doc(user.uid).get();
      if (!memberSnapshot.exists || memberSnapshot.data().active !== true) {
        clearStoredBoardId();
        window.location.replace("login.html");
        return;
      }
      if (accountActions) {
        accountActions.hidden = false;
      }
      if (boardMemberLabel) {
        boardMemberLabel.textContent = memberSnapshot.data().role === "owner"
          ? "ボード作成者"
          : "ボード参加中";
      }
      if (deleteBoardButton) {
        deleteBoardButton.hidden = memberSnapshot.data().role !== "owner";
      }
      if (isBoardPage) {
        initializeBoardPage();
      } else if (isFormPage) {
        loadFormData().catch((error) => {
          showMessage(`共有データを読み込めませんでした: ${error.message}`, true);
          disableFormControls();
        });
      }
    } catch (error) {
      showMessage(`ボードへのアクセスを確認できませんでした: ${error.message}`, true);
      disableFormControls();
    }
  }, (error) => {
    showMessage(`認証状態を確認できませんでした: ${error.message}`, true);
    disableFormControls();
  });
}

async function addAssignee() {
  showMessage("");

  const assignee = assigneeNameInput.value.trim();
  if (!assignee) {
    showMessage("担当者名を入力してください。", true);
    assigneeNameInput.focus();
    return;
  }

  if (assignees.includes(assignee)) {
    showMessage("この担当者は追加済みです。");
    assigneeNameInput.focus();
    return;
  }

  try {
    await saveAssignee(assignee);
  } catch (error) {
    showMessage(`担当者を保存できませんでした: ${error.message}`, true);
    return;
  }

  if (!assignees.includes(assignee)) {
    assignees = [...assignees, assignee];
  }
  renderAssignees();
  assigneeNameInput.value = "";
  showMessage(`${assignee}さんを担当者候補に追加しました。`);
  assigneeNameInput.focus();
}

if (deleteConfirmDialog) {
  cancelDeleteButton?.addEventListener("click", () => closeDeleteDialog());
  confirmDeleteButton?.addEventListener("click", confirmDeleteTask);
  deleteConfirmDialog.addEventListener("click", (event) => {
    if (event.target === deleteConfirmDialog) {
      closeDeleteDialog();
    }
  });
  deleteConfirmDialog.addEventListener("close", () => {
    pendingDeleteTask = null;
  });
}

leaveBoardButton?.addEventListener("click", () => {
  if (leaveBoardMessage) {
    leaveBoardMessage.textContent = "";
    leaveBoardMessage.classList.remove("is-error");
  }
  openDialog(leaveBoardDialog);
  confirmLeaveBoardButton?.focus();
});

cancelLeaveBoardButton?.addEventListener("click", () => closeDialog(leaveBoardDialog));

confirmLeaveBoardButton?.addEventListener("click", async () => {
  confirmLeaveBoardButton.disabled = true;
  try {
    await invokeBoardFunction("leaveBoard", {});
    if (!clearStoredBoardId()) {
      return;
    }
    closeDialog(leaveBoardDialog);
    window.location.replace("login.html");
  } catch (error) {
    if (leaveBoardMessage) {
      leaveBoardMessage.textContent = `退出できませんでした: ${error.message}`;
      leaveBoardMessage.classList.add("is-error");
    }
  } finally {
    confirmLeaveBoardButton.disabled = false;
  }
});

deleteBoardButton?.addEventListener("click", () => {
  if (deleteBoardMessage) {
    deleteBoardMessage.textContent = "";
    deleteBoardMessage.classList.remove("is-error");
  }
  if (deleteBoardPasswordInput) {
    deleteBoardPasswordInput.value = "";
  }
  openDialog(deleteBoardDialog);
  deleteBoardPasswordInput?.focus();
});

cancelDeleteBoardButton?.addEventListener("click", () => {
  closeDialog(deleteBoardDialog);
  if (deleteBoardPasswordInput) {
    deleteBoardPasswordInput.value = "";
  }
});

confirmDeleteBoardButton?.addEventListener("click", async () => {
  const ownerPassword = deleteBoardPasswordInput?.value ?? "";
  confirmDeleteBoardButton.disabled = true;
  try {
    await invokeBoardFunction("deleteBoard", { ownerPassword });
    if (!clearStoredBoardId()) {
      return;
    }
    closeDialog(deleteBoardDialog);
    window.location.replace("login.html");
  } catch (error) {
    if (deleteBoardMessage) {
      deleteBoardMessage.textContent = `ボードを削除できませんでした: ${error.message}`;
      deleteBoardMessage.classList.add("is-error");
    }
  } finally {
    confirmDeleteBoardButton.disabled = false;
  }
});

confirmMigrationButton?.addEventListener("click", () => initializeSharedBoard(true));
skipMigrationButton?.addEventListener("click", () => initializeSharedBoard(false));

if (isCreatePage && taskTemplate) {
  taskTemplate.addEventListener("change", () => {
    const template = TASK_TEMPLATES[taskTemplate.value];
    if (!template) {
      return;
    }
    nameInput.value = template.name;
    descriptionInput.value = template.description;
    showMessage("テンプレートを入力欄に反映しました。必要に応じて内容を編集できます。");
    nameInput.focus();
  });
}

if (isFormPage) {
  taskProgressInput.addEventListener("change", () => {
    if (!isEditPage) {
      return;
    }
    if (Number(taskProgressInput.value) === 100) {
      statusInput.value = "completed";
    } else if (statusInput.value === "completed") {
      statusInput.value = "in-progress";
    }
  });

  statusInput?.addEventListener("change", () => {
    if (statusInput.value === "completed") {
      taskProgressInput.value = "100";
    } else if (Number(taskProgressInput.value) === 100) {
      taskProgressInput.value = "90";
    }
  });

  addAssigneeButton.addEventListener("click", addAssignee);
  assigneeNameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addAssignee();
    }
  });

  if (isEditPage && deleteTaskButton) {
    deleteTaskButton.addEventListener("click", () => {
      if (editingTask) {
        openDeleteDialog(editingTask, deleteTaskButton);
      }
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isEditPage && !editingTask) {
      return;
    }
    showMessage("");

    const name = nameInput.value.trim();
    const description = descriptionInput.value.trim();
    const deadline = deadlineInput.value;
    const progress = Number(taskProgressInput.value);
    const selectedAssignees = [...assigneeOptions.querySelectorAll('input[name="assignees"]:checked')]
      .map((input) => input.value);

    if (!name) {
      showMessage("課題名を入力してください。", true);
      nameInput.focus();
      return;
    }

    if (!description) {
      showMessage("内容を入力してください。", true);
      descriptionInput.focus();
      return;
    }

    if (deadline && !isValidDateOnly(deadline)) {
      showMessage("締切日の形式が正しくありません。", true);
      deadlineInput.focus();
      return;
    }
    if (!isValidProgress(progress)) {
      showMessage("進捗率は10％単位で選択してください。", true);
      taskProgressInput.focus();
      return;
    }

    if (isEditPage) {
      const selectedStatus = progress === 100
        ? "completed"
        : statusInput ? statusInput.value : editingTask.status;
      if (!TASK_STATUSES.some((candidate) => candidate.value === selectedStatus)) {
        showMessage("進捗状況を選択してください。", true);
        statusInput?.focus();
        return;
      }

      const updatedTask = {
        id: editingTask.id,
        name,
        description,
        ...(deadline ? { deadline } : {}),
        assignees: selectedAssignees,
        status: selectedStatus === "completed" ? "completed" : selectedStatus,
        progress: selectedStatus === "completed" ? 100 : progress,
        createdAt: editingTask.createdAt,
      };
      try {
        await saveTask(updatedTask);
      } catch (error) {
        showMessage(`課題を保存できませんでした: ${error.message}`, true);
        return;
      }

      window.location.href = "index.html?updated=1";
      return;
    }

    const usedIds = new Set(tasks.map((candidate) => candidate.id));
    const newTask = {
      id: createTaskId(usedIds),
      name,
      description,
      ...(deadline ? { deadline } : {}),
      assignees: selectedAssignees,
      status: progress === 100 ? "completed" : "not-started",
      progress,
      createdAt: new Date().toISOString(),
    };

    try {
      await saveTask(newTask);
    } catch (error) {
      showMessage(`課題を保存できませんでした: ${error.message}`, true);
      return;
    }

    window.location.href = "index.html?created=1";
  });
}

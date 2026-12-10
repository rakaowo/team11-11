const STORAGE_KEY = "team11.tasks";
const ASSIGNEE_STORAGE_KEY = "team11.assignees";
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
const nameInput = document.querySelector("#task-name");
const descriptionInput = document.querySelector("#task-description");
const deadlineInput = document.querySelector("#task-deadline");
const assigneeNameInput = document.querySelector("#assignee-name");
const addAssigneeButton = document.querySelector("#add-assignee-button");
const assigneeOptions = document.querySelector("#assignee-options");
const assigneeEmptyState = document.querySelector("#assignee-empty-state");
const submitButton = document.querySelector("#submit-button");
const message = document.querySelector("#form-message, #board-message");
const taskCount = document.querySelector("#task-count");
const emptyState = document.querySelector("#empty-state");
const taskColumns = [...document.querySelectorAll(".task-column")];
const taskSearchName = document.querySelector("#task-search-name");
const taskSearchAssignee = document.querySelector("#task-search-assignee");
const clearTaskSearch = document.querySelector("#clear-task-search");
const searchResult = document.querySelector("#search-result");
const taskTemplate = document.querySelector("#task-template");
const isCreatePage = form !== null;
const isBoardPage = taskColumns.length > 0;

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

function readTasks() {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === null) {
    return [];
  }

  let tasks;
  try {
    tasks = JSON.parse(saved);
  } catch (error) {
    throw new Error("保存済みの課題データを読み取れません。ブラウザーの保存データを確認してください。", { cause: error });
  }

  if (!Array.isArray(tasks) || !tasks.every((task) =>
    task &&
    typeof task.name === "string" &&
    typeof task.description === "string" &&
    typeof task.createdAt === "string" &&
    !Number.isNaN(Date.parse(task.createdAt)) &&
    (task.deadline === undefined || isValidDateOnly(task.deadline)) &&
    (task.assignees === undefined ||
      (Array.isArray(task.assignees) &&
        task.assignees.every((assignee) => typeof assignee === "string"))) &&
    (task.status === undefined ||
      TASK_STATUSES.some((status) => status.value === task.status))
  )) {
    throw new Error("保存済みの課題データの形式が正しくありません。");
  }

  return tasks.map((task) => ({
    ...task,
    assignees: task.assignees ?? [],
    status: task.status ?? "not-started",
  }));
}

function readAssignees() {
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
  message.textContent = text;
  message.classList.toggle("is-error", isError);
}

function renderAssignees() {
  const selectedAssignees = new Set(
    [...assigneeOptions.querySelectorAll('input[name="assignees"]:checked')]
      .map((input) => input.value)
  );
  assigneeOptions.replaceChildren();

  for (const assignee of assignees) {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    const name = document.createElement("span");

    label.className = "assignee-option";
    checkbox.type = "checkbox";
    checkbox.name = "assignees";
    checkbox.value = assignee;
    checkbox.checked = selectedAssignees.has(assignee);
    name.textContent = assignee;
    label.append(checkbox, name);
    assigneeOptions.append(label);
  }

  assigneeEmptyState.hidden = assignees.length > 0;
}

function renderTasks() {
  for (const column of taskColumns) {
    column.querySelector(".task-list").replaceChildren();
  }

  const nameQuery = taskSearchName?.value.trim().toLocaleLowerCase("ja-JP") ?? "";
  const assigneeQuery = taskSearchAssignee?.value.trim().toLocaleLowerCase("ja-JP") ?? "";
  const filteredTasks = tasks.filter((task) => {
    const nameMatches = !nameQuery ||
      task.name.toLocaleLowerCase("ja-JP").includes(nameQuery);
    const assigneeMatches = !assigneeQuery ||
      task.assignees.some((assignee) =>
        assignee.toLocaleLowerCase("ja-JP").includes(assigneeQuery)
      );
    return nameMatches && assigneeMatches;
  });

  filteredTasks.forEach((task) => {
    const taskIndex = tasks.findIndex((candidate) => candidate === task);
    const column = taskColumns.find((candidate) => candidate.dataset.status === task.status);
    const taskList = column.querySelector(".task-list");
    const item = document.createElement("li");
    const card = document.createElement("article");
    const title = document.createElement("h3");
    const description = document.createElement("p");
    const assigneeList = document.createElement("p");
    const deadline = task.deadline ? document.createElement("p") : null;
    const createdAt = document.createElement("p");
    const statusField = document.createElement("label");
    const statusLabel = document.createElement("span");
    const statusSelect = document.createElement("select");

    card.className = "task-card";
    title.textContent = task.name;
    description.className = "task-description";
    description.textContent = task.description.split(/\r\n|\r|\n/, 1)[0];
    description.title = task.description;
    assigneeList.className = "task-assignees";
    assigneeList.textContent = task.assignees.length
      ? `担当者: ${task.assignees.join("、")}`
      : "担当者: 未設定";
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

    for (const status of TASK_STATUSES) {
      const option = document.createElement("option");
      option.value = status.value;
      option.textContent = status.label;
      option.selected = status.value === task.status;
      statusSelect.append(option);
    }

    statusSelect.addEventListener("change", () => updateTaskStatus(task, taskIndex, statusSelect.value));
    statusField.append(statusLabel, statusSelect);
    card.append(title, description, assigneeList);
    if (deadline) {
      card.append(deadline);
    }
    card.append(createdAt, statusField);
    item.append(card);
    taskList.append(item);
  });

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

function updateTaskStatus(task, taskIndex, status) {
  if (!TASK_STATUSES.some((candidate) => candidate.value === status)) {
    showMessage("進捗状況を更新できませんでした。", true);
    renderTasks();
    return;
  }

  const updatedTasks = tasks.map((candidate) =>
    candidate === task ? { ...candidate, status } : candidate
  );

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedTasks));
  } catch (error) {
    showMessage("進捗状況を保存できませんでした。ブラウザーの保存領域を確認してください。", true);
    renderTasks();
    return;
  }

  tasks = updatedTasks;
  renderTasks();
  const label = TASK_STATUSES.find((candidate) => candidate.value === status).label;
  showMessage(`「${task.name}」を「${label}」に変更しました。該当の一覧へ移動しました。`);
  document.querySelector(`[data-task-index="${taskIndex}"]`)?.focus();
}

let tasks = [];
let assignees = [];
try {
  tasks = readTasks();
  if (isCreatePage) {
    assignees = readAssignees();
    renderAssignees();
  }
  if (isBoardPage) {
    renderTasks();
    taskSearchName.addEventListener("input", renderTasks);
    taskSearchAssignee.addEventListener("input", renderTasks);
    clearTaskSearch.addEventListener("click", () => {
      taskSearchName.value = "";
      taskSearchAssignee.value = "";
      renderTasks();
      taskSearchName.focus();
    });
    if (new URLSearchParams(window.location.search).get("created") === "1") {
      showMessage("課題を登録しました。");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }
} catch (error) {
  showMessage(error.message, true);
  if (submitButton) {
    submitButton.disabled = true;
  }
  if (addAssigneeButton) {
    addAssigneeButton.disabled = true;
  }
}

function addAssignee() {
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

  const updatedAssignees = [...assignees, assignee];
  try {
    window.localStorage.setItem(ASSIGNEE_STORAGE_KEY, JSON.stringify(updatedAssignees));
  } catch (error) {
    showMessage("担当者を保存できませんでした。ブラウザーの保存領域を確認してください。", true);
    return;
  }

  assignees = updatedAssignees;
  renderAssignees();
  assigneeNameInput.value = "";
  showMessage(`${assignee}さんを担当者候補に追加しました。`);
  assigneeNameInput.focus();
}

if (isCreatePage) {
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

  addAssigneeButton.addEventListener("click", addAssignee);
  assigneeNameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addAssignee();
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    showMessage("");

    const name = nameInput.value.trim();
    const description = descriptionInput.value.trim();
    const deadline = deadlineInput.value;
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

    const newTask = {
      name,
      description,
      ...(deadline ? { deadline } : {}),
      assignees: selectedAssignees,
      status: "not-started",
      createdAt: new Date().toISOString(),
    };
    const updatedTasks = [...tasks, newTask];

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedTasks));
    } catch (error) {
      showMessage("課題を保存できませんでした。ブラウザーの保存領域を確認してください。", true);
      return;
    }

    window.location.href = "index.html?created=1";
  });
}

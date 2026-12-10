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
const statusInput = document.querySelector("#task-status");
const assigneeNameInput = document.querySelector("#assignee-name");
const addAssigneeButton = document.querySelector("#add-assignee-button");
const assigneeOptions = document.querySelector("#assignee-options");
const assigneeEmptyState = document.querySelector("#assignee-empty-state");
const submitButton = document.querySelector("#submit-button");
const deleteTaskButton = document.querySelector("#delete-task-button");
const message = document.querySelector("#form-message, #board-message");
const taskCount = document.querySelector("#task-count");
const completionRate = document.querySelector("#completion-rate");
const completionProgress = document.querySelector("#completion-progress");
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

const isEditPage = form?.dataset.formMode === "edit";
const isCreatePage = form !== null && !isEditPage;
const isFormPage = form !== null;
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

function readTasks() {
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
      TASK_STATUSES.some((status) => status.value === task.status))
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

    return {
      ...task,
      id: taskId,
      assignees: task.assignees ?? [],
      status: task.status ?? "not-started",
    };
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
  if (!message) {
    return;
  }
  message.textContent = text;
  message.classList.toggle("is-error", isError);
}

function renderAssignees(initialSelected = null) {
  const selectedAssignees = initialSelected !== null
    ? new Set(initialSelected)
    : new Set(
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

let tasks = [];
let assignees = [];
let editingTask = null;
let pendingDeleteTask = null;
let deleteDialogTrigger = null;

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
function confirmDeleteTask() {
  if (!pendingDeleteTask) {
    return;
  }

  const targetTask = pendingDeleteTask;
  const updatedTasks = tasks.filter((candidate) => candidate.id !== targetTask.id);

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedTasks));
  } catch {
    closeDeleteDialog();
    showMessage("課題を削除できませんでした。ブラウザーの保存領域を確認してください。", true);
    return;
  }

  tasks = updatedTasks;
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
  const filteredTasks = tasks.filter((task) => {
    const nameMatches = !nameQuery || task.name === nameQuery;
    const assigneeMatches = !assigneeQuery ||
      task.assignees.includes(assigneeQuery);
    return nameMatches && assigneeMatches;
  });

  filteredTasks.forEach((task) => {
    const taskIndex = tasks.findIndex((candidate) => candidate.id === task.id);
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
    card.append(createdAt, statusField, actions);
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
  const completedCount = tasks.filter((task) => task.status === "completed").length;
  const percentage = tasks.length === 0 ? 0 : Math.round((completedCount / tasks.length) * 100);
  completionRate.textContent = `${percentage}%`;
  completionProgress.value = percentage;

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

function updateTaskStatus(task, taskIndex, status) {
  if (!TASK_STATUSES.some((candidate) => candidate.value === status)) {
    showMessage("進捗状況を更新できませんでした。", true);
    renderTasks();
    return;
  }

  const updatedTasks = tasks.map((candidate) =>
    candidate.id === task.id ? { ...candidate, status } : candidate
  );

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedTasks));
  } catch {
    showMessage("進捗状況を保存できませんでした。ブラウザーの保存領域を確認してください。", true);
    renderTasks();
    return;
  }

  tasks = updatedTasks;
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

try {
  tasks = readTasks();
  if (isFormPage) {
    assignees = readAssignees();
    if (isEditPage) {
      const editTaskId = new URLSearchParams(window.location.search).get("id");
      editingTask = editTaskId
        ? tasks.find((candidate) => candidate.id === editTaskId) ?? null
        : null;

      if (!editingTask) {
        renderAssignees();
        disableFormControls();
        showMessage("指定された課題が見つかりません。課題一覧から選択してください。", true);
      } else {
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
        if (statusInput) {
          statusInput.value = editingTask.status;
        }
      }
    } else {
      renderAssignees();
    }
  }
  if (isBoardPage) {
    assignees = readAssignees();
    renderTasks();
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
} catch (error) {
  showMessage(error.message, true);
  disableFormControls();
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
  } catch {
    showMessage("担当者を保存できませんでした。ブラウザーの保存領域を確認してください。", true);
    return;
  }

  assignees = updatedAssignees;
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

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (isEditPage && !editingTask) {
      return;
    }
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

    if (deadline && !isValidDateOnly(deadline)) {
      showMessage("締切日の形式が正しくありません。", true);
      deadlineInput.focus();
      return;
    }

    if (isEditPage) {
      const selectedStatus = statusInput ? statusInput.value : editingTask.status;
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
        status: selectedStatus,
        createdAt: editingTask.createdAt,
      };
      const updatedTasks = tasks.map((candidate) =>
        candidate.id === editingTask.id ? updatedTask : candidate
      );

      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedTasks));
      } catch {
        showMessage("課題を保存できませんでした。ブラウザーの保存領域を確認してください。", true);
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
      status: "not-started",
      createdAt: new Date().toISOString(),
    };
    const updatedTasks = [...tasks, newTask];

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedTasks));
    } catch {
      showMessage("課題を保存できませんでした。ブラウザーの保存領域を確認してください。", true);
      return;
    }

    window.location.href = "index.html?created=1";
  });
}

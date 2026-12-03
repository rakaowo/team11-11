const STORAGE_KEY = "team11.tasks";
const ASSIGNEE_STORAGE_KEY = "team11.assignees";

const form = document.querySelector("#task-form");
const nameInput = document.querySelector("#task-name");
const descriptionInput = document.querySelector("#task-description");
const assigneeNameInput = document.querySelector("#assignee-name");
const addAssigneeButton = document.querySelector("#add-assignee-button");
const assigneeOptions = document.querySelector("#assignee-options");
const assigneeEmptyState = document.querySelector("#assignee-empty-state");
const submitButton = document.querySelector("#submit-button");
const message = document.querySelector("#form-message");
const taskList = document.querySelector("#task-list");
const taskCount = document.querySelector("#task-count");
const emptyState = document.querySelector("#empty-state");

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
    (task.assignees === undefined ||
      (Array.isArray(task.assignees) &&
        task.assignees.every((assignee) => typeof assignee === "string")))
  )) {
    throw new Error("保存済みの課題データの形式が正しくありません。");
  }

  return tasks;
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
  taskList.replaceChildren();

  for (const task of tasks) {
    const item = document.createElement("li");
    const card = document.createElement("article");
    const title = document.createElement("h3");
    const description = document.createElement("p");
    const assignees = document.createElement("p");

    card.className = "task-card";
    title.textContent = task.name;
    description.textContent = task.description;
    assignees.className = "task-assignees";
    assignees.textContent = task.assignees?.length
      ? `担当者: ${task.assignees.join("、")}`
      : "担当者: 未設定";
    card.append(title, description, assignees);
    item.append(card);
    taskList.append(item);
  }

  taskCount.textContent = String(tasks.length);
  emptyState.hidden = tasks.length > 0;
}

let tasks = [];
let assignees = [];
try {
  tasks = readTasks();
  assignees = readAssignees();
  renderAssignees();
  renderTasks();
} catch (error) {
  showMessage(error.message, true);
  submitButton.disabled = true;
  addAssigneeButton.disabled = true;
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
    assignees: selectedAssignees,
    createdAt: new Date().toISOString(),
  };
  const updatedTasks = [...tasks, newTask];

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedTasks));
  } catch (error) {
    showMessage("課題を保存できませんでした。ブラウザーの保存領域を確認してください。", true);
    return;
  }

  tasks = updatedTasks;
  renderTasks();
  form.reset();
  showMessage("課題を登録しました。");
  nameInput.focus();
});

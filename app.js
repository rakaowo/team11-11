const STORAGE_KEY = "team11.tasks";

const form = document.querySelector("#task-form");
const nameInput = document.querySelector("#task-name");
const descriptionInput = document.querySelector("#task-description");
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
    typeof task.createdAt === "string"
  )) {
    throw new Error("保存済みの課題データの形式が正しくありません。");
  }

  return tasks;
}

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("is-error", isError);
}

function renderTasks() {
  taskList.replaceChildren();

  for (const task of tasks) {
    const item = document.createElement("li");
    const card = document.createElement("article");
    const title = document.createElement("h3");
    const description = document.createElement("p");

    card.className = "task-card";
    title.textContent = task.name;
    description.textContent = task.description;
    card.append(title, description);
    item.append(card);
    taskList.append(item);
  }

  taskCount.textContent = String(tasks.length);
  emptyState.hidden = tasks.length > 0;
}

let tasks = [];
try {
  tasks = readTasks();
  renderTasks();
} catch (error) {
  showMessage(error.message, true);
  submitButton.disabled = true;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  showMessage("");

  const name = nameInput.value.trim();
  const description = descriptionInput.value.trim();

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

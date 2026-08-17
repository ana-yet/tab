/* =========================================================
   ELEMENTS
========================================================= */

const clock = document.querySelector("#clock");
const dateElement = document.querySelector("#date");
const greeting = document.querySelector("#greeting");

const searchForm = document.querySelector("#searchForm");
const searchInput = document.querySelector("#searchInput");

const goalTitle = document.querySelector("#goalTitle");
const progressBar = document.querySelector("#progressBar");
const progressText = document.querySelector("#progressText");

const editGoalButton = document.querySelector("#editGoalButton");

const goalModal = document.querySelector("#goalModal");
const goalInput = document.querySelector("#goalInput");

const closeGoalButton = document.querySelector("#closeGoalButton");
const cancelGoalButton = document.querySelector("#cancelGoalButton");
const saveGoalButton = document.querySelector("#saveGoalButton");

const focusButton = document.querySelector("#focusButton");

const focusOverlay = document.querySelector("#focusOverlay");
const timerElement = document.querySelector("#timer");
const focusGoal = document.querySelector("#focusGoal");

const pauseButton = document.querySelector("#pauseButton");
const stopButton = document.querySelector("#stopButton");


/* =========================================================
   CLOCK
========================================================= */

function updateClock() {
  const now = new Date();

  clock.textContent = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function updateDateAndGreeting() {
  const now = new Date();

  dateElement.textContent =
    now.toLocaleDateString([], {
      weekday: "long",
      month: "long",
      day: "numeric"
    });

  const hour = now.getHours();

  if (hour < 12) {
    greeting.textContent = "Good morning.";
  } else if (hour < 18) {
    greeting.textContent = "Good afternoon.";
  } else {
    greeting.textContent = "Good evening.";
  }
}

updateClock();
updateDateAndGreeting();

setInterval(updateClock, 1000);


/* =========================================================
   SEARCH
========================================================= */

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const query = searchInput.value.trim();

  if (!query) {
    return;
  }

  const url =
    `https://www.google.com/search?q=${encodeURIComponent(query)}`;

  window.location.href = url;
});


/* =========================================================
   GOAL STORAGE
========================================================= */

const STORAGE_KEY = "newTabGoal";

function getGoal() {
  const storedGoal =
    localStorage.getItem(STORAGE_KEY);

  if (!storedGoal) {
    return {
      title: "Set your main goal for today",
      progress: 0
    };
  }

  try {
    return JSON.parse(storedGoal);
  } catch {
    return {
      title: "Set your main goal for today",
      progress: 0
    };
  }
}

function saveGoal(goal) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(goal)
  );
}

function renderGoal() {
  const goal = getGoal();

  goalTitle.textContent = goal.title;

  progressBar.style.width =
    `${goal.progress}%`;

  progressText.textContent =
    `${goal.progress}%`;

  focusGoal.textContent =
    goal.title;
}

renderGoal();


/* =========================================================
   GOAL MODAL
========================================================= */

function openGoalModal() {
  const goal = getGoal();

  goalInput.value =
    goal.title === "Set your main goal for today"
      ? ""
      : goal.title;

  goalModal.classList.remove("hidden");

  setTimeout(() => {
    goalInput.focus();
  }, 50);
}

function closeGoalModal() {
  goalModal.classList.add("hidden");
}

editGoalButton.addEventListener(
  "click",
  openGoalModal
);

closeGoalButton.addEventListener(
  "click",
  closeGoalModal
);

cancelGoalButton.addEventListener(
  "click",
  closeGoalModal
);

saveGoalButton.addEventListener(
  "click",
  () => {

    const title =
      goalInput.value.trim();

    if (!title) {
      return;
    }

    const oldGoal = getGoal();

    saveGoal({
      title,
      progress: oldGoal.progress
    });

    renderGoal();

    closeGoalModal();
  }
);


/* =========================================================
   GOAL MODAL KEYBOARD
========================================================= */

goalInput.addEventListener(
  "keydown",
  (event) => {

    if (event.key === "Enter") {
      saveGoalButton.click();
    }

    if (event.key === "Escape") {
      closeGoalModal();
    }

  }
);

goalModal.addEventListener(
  "click",
  (event) => {

    if (event.target === goalModal) {
      closeGoalModal();
    }

  }
);


/* =========================================================
   FOCUS TIMER
========================================================= */

const FOCUS_DURATION = 25 * 60;

let remainingSeconds =
  FOCUS_DURATION;

let timerInterval = null;
let isPaused = false;


function formatTime(seconds) {
  const minutes =
    Math.floor(seconds / 60);

  const remaining =
    seconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}


function renderTimer() {
  timerElement.textContent =
    formatTime(remainingSeconds);
}


function startTimer() {
  if (timerInterval) {
    return;
  }

  timerInterval =
    setInterval(() => {

      if (isPaused) {
        return;
      }

      remainingSeconds--;

      renderTimer();

      if (remainingSeconds <= 0) {
        completeTimer();
      }

    }, 1000);
}


function completeTimer() {
  clearInterval(timerInterval);

  timerInterval = null;

  remainingSeconds =
    FOCUS_DURATION;

  isPaused = false;

  pauseButton.textContent =
    "Pause";

  alert("Focus session complete. Nice work! 🎯");

  focusOverlay.classList.add("hidden");

  renderTimer();
}


function openFocus() {
  const goal = getGoal();

  focusGoal.textContent =
    goal.title;

  remainingSeconds =
    FOCUS_DURATION;

  isPaused = false;

  pauseButton.textContent =
    "Pause";

  renderTimer();

  focusOverlay.classList.remove(
    "hidden"
  );

  startTimer();
}


function stopFocus() {
  clearInterval(timerInterval);

  timerInterval = null;

  remainingSeconds =
    FOCUS_DURATION;

  isPaused = false;

  pauseButton.textContent =
    "Pause";

  focusOverlay.classList.add(
    "hidden"
  );

  renderTimer();
}


focusButton.addEventListener(
  "click",
  openFocus
);


pauseButton.addEventListener(
  "click",
  () => {

    isPaused = !isPaused;

    pauseButton.textContent =
      isPaused
        ? "Resume"
        : "Pause";

  }
);


stopButton.addEventListener(
  "click",
  stopFocus
);


/* =========================================================
   KEYBOARD SHORTCUTS
========================================================= */

document.addEventListener(
  "keydown",
  (event) => {

    /*
      "/" focuses search
    */

    if (
      event.key === "/" &&
      document.activeElement !== searchInput &&
      document.activeElement !== goalInput
    ) {

      event.preventDefault();

      searchInput.focus();

    }


    /*
      Escape closes overlays
    */

    if (event.key === "Escape") {

      closeGoalModal();

      if (!focusOverlay.classList.contains("hidden")) {
        stopFocus();
      }

    }

  }
);


/* =========================================================
   INITIAL TIMER
========================================================= */

renderTimer();
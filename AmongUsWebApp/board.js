const board = document.querySelector("main");
const tasks = [...board.querySelectorAll("button")];
const count = document.querySelector("#count");
const track = document.querySelector("#track");
const label = document.querySelector("#progress-label");
const undo = document.querySelector("#undo");
const reset = document.querySelector("#reset");
const dialog = document.querySelector("dialog");
const fullscreen = document.querySelector("#fullscreen");
const storageKey = "amongus.taskboard.v1";
const previous = [];

// A small room symbol makes the colour key usable from across the room.
const symbols = {
    "Admin": "M3 4h18v13H3zM12 17v4m-5 0h10M7 9h4m-4 4h7",
    "Cafeteria": "M5 3v5m3-5v5m3-5v5a3 3 0 0 1-6 0m3 3v10m10 0V3q-4 3-4 10h4",
    "Electrical": "M14 2 4 14h7l-1 8 10-12h-7z",
    "Laboratory": "M9 3h6m-5 0v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 13q2-1 4 0t4 0",
    "Lower Engine": "M3 5h18v14H3zM7 9l5 5 5-5",
    "Medbay": "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
    "Navigation": "M3 11 21 3l-8 18-2-8z",
    "Storage": "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 5l9 5",
    "Upper Engine": "M3 5h18v14H3zM7 15l5-5 5 5",
    "Weapons": "M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M12 2v5m0 10v5M2 12h5m10 0h5"
};

for (const task of tasks) {
    const room = task.dataset.room;
    const title = document.createElement("span");
    title.className = "name";
    title.textContent = task.textContent;
    task.replaceChildren(title);

    const tag = document.createElement("span");
    tag.className = "room";
    tag.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${symbols[room]}"/></svg>`;
    tag.append(room);
    task.prepend(tag);
    track.append(document.createElement("span"));
}

// Store names rather than positions so rearranging the board preserves ticks.
const names = tasks.map(task => task.querySelector(".name").textContent);
function readProgress() {
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey));
        if (Array.isArray(saved)) return new Set(names.filter(name => saved.includes(name)));
    } catch {
        // The board also works in memory when storage is unavailable.
    }
    return new Set();
}

let completed = readProgress();

function render() {
    tasks.forEach((task, index) => {
        task.setAttribute("aria-pressed", completed.has(names[index]));
        track.children[index].classList.toggle("filled", index < completed.size);
    });
    count.textContent = completed.size + " / " + tasks.length;
    const finished = completed.size === tasks.length;
    label.textContent = finished ? "All tasks complete!" : "Tasks complete";
    label.classList.toggle("finished", finished);
    undo.disabled = !previous.length;
    reset.disabled = !completed.size;
}

function save() {
    render();
    try {
        localStorage.setItem(storageKey, JSON.stringify([...completed]));
    } catch {
        // Continue the round even if the browser cannot save.
    }
}

function change(next) {
    previous.push(completed);
    if (previous.length > 100) previous.shift();
    completed = next;
    save();
}

tasks.forEach((task, index) => {
    task.onclick = () => {
        const next = new Set(completed);
        const name = names[index];
        if (next.has(name)) next.delete(name);
        else next.add(name);
        change(next);
    };
});

undo.onclick = () => {
    if (!previous.length) return;
    completed = previous.pop();
    save();
};

reset.onclick = () => dialog.showModal();
dialog.querySelector("form").onsubmit = event => {
    if (event.submitter?.value === "reset") change(new Set());
};

// Move between tasks using a keyboard or TV remote, even when the grid reflows.
board.onkeydown = event => {
    const columns = getComputedStyle(board).gridTemplateColumns.split(" ").length;
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
    if (!(event.key in move)) return;
    event.preventDefault();
    tasks[tasks.indexOf(event.target) + move[event.key]]?.focus();
};

document.addEventListener("keydown", event => {
    if (dialog.open || event.altKey || event.shiftKey) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (!event.repeat) undo.click();
    }
});

fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.onclick = async () => {
    try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch {
        fullscreen.title = "Full screen unavailable. Try your browser’s full screen command.";
    }
};
document.addEventListener("fullscreenchange", () => {
    fullscreen.title = document.fullscreenElement ? "Exit full screen" : "Full screen";
    fullscreen.setAttribute("aria-label", fullscreen.title);
});

window.addEventListener("storage", event => {
    if (event.key !== storageKey && event.key !== null) return;
    if (dialog.open) dialog.close("cancel");
    previous.length = 0;
    completed = readProgress();
    render();
});

render();

import { currentProvider, initializeSearch, renderProviders } from "./search.js";
import { defaultProviders, validateProvider } from "./providers.js";
import { defaultsPath, initialLayout, readLayout, storageKey, websiteURL } from "./layout.js";

const byId = id => document.getElementById(id);
const dialog = byId("editor");
const form = byId("shortcut-form");
const providerDialog = byId("provider-editor");
const providerForm = byId("provider-form");
let originalProvider;
const status = byId("status");
const artwork = new Map();
let layout;
let editing = false;
let selectedId;
let chosenIcon;
let previousRemoval;
let visibleOrder = [];
let position = 0;
let draggedTile = null;

function clearDropTarget() {
    document.querySelector(".drop-target")?.classList.remove("drop-target");
}

function enableDragging(tile, site) {
    tile.draggable = true;
    tile.dataset.siteId = site.id;
    tile.ondragstart = event => {
        draggedTile = tile;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", site.id);
        tile.classList.add("dragging");
    };
    tile.ondragend = () => {
        draggedTile = null;
        tile.classList.remove("dragging");
        clearDropTarget();
    };
}

// A group name identifies a group destination. Quick access uses null.
function enableDrops(container, group) {
    container.ondragover = event => {
        if (!editing || !draggedTile?.isConnected) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        const target = event.target.closest(".tile") || container;
        if (!target.classList.contains("drop-target")) {
            clearDropTarget();
            target.classList.add("drop-target");
        }
    };
    container.ondragleave = event => {
        if (!container.contains(event.relatedTarget)) clearDropTarget();
    };
    container.ondrop = event => {
        if (!editing || !draggedTile?.isConnected) return;
        event.preventDefault();
        const id = draggedTile.dataset.siteId;
        const targetId = event.target.closest(".tile")?.dataset.siteId;
        clearDropTarget();
        if (id === targetId) return;
        const sites = layout.sites.map(site => {
            if (site.id !== id) return site;
            return group === null ? { ...site, pinned: true } : { ...site, group };
        });
        const belongs = site => group === null ? site.pinned : site.group === group;
        const members = sites.filter(belongs);
        const from = members.findIndex(site => site.id === id);
        const to = targetId ? members.findIndex(site => site.id === targetId) : members.length - 1;
        const [moved] = members.splice(from, 1);
        members.splice(to, 0, moved);
        // Reuse only destination slots so other shortcuts keep their relative order.
        let index = 0;
        const ordered = sites.map(site => belongs(site) ? members[index++] : site);
        save({ ...layout, sites: ordered }, moved.name + " moved to " + (group ?? "Quick access") + ".");
    };
}

function renameGroup(name) {
    const newName = prompt("Rename group", name)?.trim();
    if (!newName || newName === name) return;
    if (layout.sites.some(site => site.group !== name && site.group.toLowerCase() === newName.toLowerCase())) {
        status.textContent = "A group with that name already exists.";
        return;
    }
    const renamePreference = groups => groups.filter(group => group !== newName)
        .map(group => group === name ? newName : group);
    const sites = layout.sites.map(site => site.group === name ? { ...site, group: newName } : site);
    if (save({ ...layout, sites, collapsed: renamePreference(layout.collapsed),
        groupOrder: renamePreference(layout.groupOrder),
        wideGroups: renamePreference(layout.wideGroups) }, "Renamed " + name + " to " + newName + ".")) {
        if (previousRemoval?.site.group === name) previousRemoval.site.group = newName;
        Array.from(byId("groups").querySelectorAll("summary")).find(item => item.textContent === newName)?.focus();
    }
}

function save(next, message = "") {
    try {
        localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
        status.textContent = "Could not save in this browser. Check site storage or try a smaller icon.";
        byId("form-message").textContent = status.textContent;
        return false;
    }
    layout = next;
    status.textContent = message;
    renderLibrary();
    return true;
}

function makeTile(site, neighbors) {
    const tile = document.createElement(editing ? "button" : "a");
    tile.className = "tile";
    tile.title = site.name;
    if (editing) {
        tile.onclick = () => openEditor(site, neighbors);
        enableDragging(tile, site);
    } else {
        tile.href = site.url;
    }
    const icon = document.createElement("img");
    icon.className = "tile-icon";
    icon.alt = "";
    icon.draggable = false;
    icon.onerror = () => {
        const initials = document.createElement("span");
        initials.className = "tile-icon";
        initials.setAttribute("aria-hidden", "true");
        initials.textContent = site.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("");
        icon.replaceWith(initials);
    };
    icon.src = site.icon || new URL("/favicon.ico", site.url).href;
    const label = document.createElement("span");
    label.className = "tile-label";
    label.textContent = site.name;
    tile.append(icon, label);
    return tile;
}

function fillTiles(container, sites) {
    const neighbors = sites.map(site => site.id);
    container.replaceChildren(...sites.map(site => makeTile(site, neighbors)));
}

// Small grid tracks let a short card finish before the card beside it.
// Measure the natural card height again after a resize, wrap or collapse.
const groupSizes = new ResizeObserver(entries => {
    for (const { target } of entries) {
        const height = target.getBoundingClientRect().height;
        target.style.setProperty("--rows", Math.ceil((height + 16) / 4));
    }
});

function groupHandle(name, names) {
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "group-handle";
    handle.setAttribute("aria-label", "Move " + name);
    handle.title = "Drag to move group, or use the arrow keys";
    handle.onclick = event => event.preventDefault();

    function moveTo(index) {
        const from = names.indexOf(name);
        if (index < 0 || index >= names.length || index === from) return;
        const order = names.slice();
        order.splice(from, 1);
        order.splice(index, 0, name);
        if (save({ ...layout, groupOrder: order }, name + " moved to position " + (index + 1) + ".")) {
            byId("groups").children[index].querySelector(".group-handle").focus({ preventScroll: true });
        }
    }
    handle.onkeydown = event => {
        const directions = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
        if (!(event.key in directions)) return;
        event.preventDefault();
        moveTo(names.indexOf(name) + directions[event.key]);
    };
    handle.onpointerdown = event => {
        if (!event.isPrimary || event.button !== 0) return;
        handle.setPointerCapture(event.pointerId);
        let x = event.clientX;
        let y = event.clientY;
        let frame;
        const source = handle.closest("details");
        const targetAt = (x, y) => document.elementFromPoint(x, y)?.closest("#groups > details");
        function track() {
            if (!handle.isConnected || !handle.hasPointerCapture(event.pointerId)) return;
            const target = targetAt(x, y);
            if (target !== source && target) target.classList.add("group-destination");
            for (const card of byId("groups").querySelectorAll(".group-destination")) {
                if (card !== target) card.classList.remove("group-destination");
            }
            if (y < 40) window.scrollBy(0, -10);
            if (y > innerHeight - 40) window.scrollBy(0, 10);
            frame = requestAnimationFrame(track);
        }
        handle.onpointermove = move => {
            if (move.pointerId !== event.pointerId) return;
            x = move.clientX;
            y = move.clientY;
            if (!frame && Math.hypot(x - event.clientX, y - event.clientY) > 5) {
                source.classList.add("dragging");
                track();
            }
        };
        handle.onlostpointercapture = () => {
            cancelAnimationFrame(frame);
            source.classList.remove("dragging");
            byId("groups").querySelector(".group-destination")?.classList.remove("group-destination");
            handle.onpointermove = handle.onpointerup = null;
        };
        handle.onpointerup = up => {
            if (up.pointerId !== event.pointerId || !frame) return;
            const target = targetAt(up.clientX, up.clientY);
            if (target) moveTo(names.indexOf(target.dataset.group));
        };
    };
    return handle;
}

function renderLibrary() {
    const pinned = layout.sites.filter(site => site.pinned);
    enableDrops(byId("quick"), null);
    fillTiles(byId("quick"), pinned);
    if (!pinned.length) byId("quick").textContent = editing ? "Drop a shortcut here to pin it." : "Pin a shortcut here from Edit layout.";
    groupSizes.disconnect();
    byId("groups").replaceChildren();
    const present = new Set(layout.sites.map(site => site.group).filter(Boolean));
    const groupNames = [...new Set([...layout.groupOrder.filter(name => present.has(name)), ...present])];
    byId("groups").classList.toggle("ordered", layout.groupOrder.length > 0 || editing);
    for (const name of groupNames) {
        const section = document.createElement("details");
        section.dataset.group = name;
        const sites = layout.sites.filter(site => site.group === name);
        const autoWidth = Math.min(sites.length, 5);
        const wide = layout.wideGroups.includes(name);
        section.style.setProperty("--span", wide ? Math.max(3, autoWidth + 2) : autoWidth);
        section.open = !layout.collapsed.includes(name);
        const heading = document.createElement("summary");
        heading.textContent = name;
        const tiles = document.createElement("div");
        tiles.className = "tiles";
        fillTiles(tiles, sites);
        section.append(heading, tiles);
        if (editing) {
            heading.append(groupHandle(name, groupNames));
            const width = document.createElement("button");
            width.className = "wide-toggle";
            width.textContent = "Wide";
            width.setAttribute("aria-label", "Wide layout for " + name);
            width.setAttribute("aria-pressed", String(wide));
            width.onclick = () => {
                const wideGroups = layout.wideGroups.filter(group => group !== name);
                if (!wide) wideGroups.push(name);
                if (save({ ...layout, wideGroups })) {
                    Array.from(byId("groups").querySelectorAll(".wide-toggle"))
                        .find(button => button.getAttribute("aria-label") === width.getAttribute("aria-label"))?.focus();
                }
            };
            const rename = document.createElement("button");
            rename.textContent = "Rename";
            rename.setAttribute("aria-label", "Rename " + name);
            rename.onclick = () => renameGroup(name);
            section.append(width, rename);
            enableDrops(section, name);
        }
        byId("groups").append(section);
        groupSizes.observe(section, { box: "border-box" });
        section.ontoggle = () => {
            if (!section.isConnected || section.open === !layout.collapsed.includes(name)) return;
            const collapsed = layout.collapsed.filter(group => group !== name);
            if (!section.open) collapsed.push(name);
            if (save({ ...layout, collapsed })) {
                Array.from(byId("groups").children).find(group => group.firstChild.textContent === name)?.firstChild.focus();
            } else {
                section.open = !layout.collapsed.includes(name);
            }
        };
    }
}

function showIconChoices() {
    const choices = new Map([["", "Automatic favicon"], ...artwork]);
    if (chosenIcon && !choices.has(chosenIcon)) choices.set(chosenIcon, "Custom image");
    const buttons = [];
    for (const [src, label] of choices) {
        const button = document.createElement("button");
        button.type = "button";
        button.title = label;
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", String(src === chosenIcon));
        if (src) {
            const image = document.createElement("img");
            image.src = src;
            image.alt = "";
            button.append(image);
        } else {
            button.textContent = "Auto";
        }
        button.onclick = () => {
            chosenIcon = src;
            buttons.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
        };
        buttons.push(button);
    }
    byId("icon-choices").replaceChildren(...buttons);
}

function updateMoveButtons() {
    byId("earlier").disabled = position === 0;
    byId("later").disabled = position === visibleOrder.length - 1;
}

function openEditor(site, neighbors = []) {
    form.reset();
    byId("form-message").textContent = "";
    selectedId = site?.id;
    chosenIcon = site?.icon || "";
    visibleOrder = neighbors;
    position = neighbors.indexOf(selectedId);
    byId("editor-title").textContent = site ? "Edit shortcut" : "Add shortcut";
    form.elements.url.value = site?.url || "";
    form.elements.name.value = site?.name || "";
    form.elements.group.value = site?.group || "";
    form.elements.pinned.checked = site?.pinned ?? true;
    const groups = new Set(layout.sites.map(item => item.group).filter(Boolean));
    byId("group-names").replaceChildren(...Array.from(groups, name => new Option(name)));
    byId("order-controls").hidden = !site;
    updateMoveButtons();
    showIconChoices();
    dialog.showModal();
}

function moveSelection(direction) {
    position += direction;
    byId("form-message").textContent = "Position " + (position + 1) + " of " + visibleOrder.length;
    updateMoveButtons();
}

form.onsubmit = event => {
    event.preventDefault();
    try {
        const url = websiteURL(form.elements.url.value);
        const group = form.elements.group.value.trim();
        const pinned = form.elements.pinned.checked;
        if (!pinned && !group) throw new Error("Choose a group or pin this shortcut to Quick access.");
        const site = {
            id: selectedId || crypto.randomUUID(),
            url: url.href,
            name: form.elements.name.value.trim() || url.hostname,
            group, pinned, icon: chosenIcon
        };
        const sites = layout.sites.slice();
        const oldIndex = sites.findIndex(item => item.id === selectedId);
        if (oldIndex < 0) {
            sites.push(site);
        } else {
            const targetIndex = sites.findIndex(item => item.id === visibleOrder[position]);
            sites.splice(oldIndex, 1);
            sites.splice(targetIndex, 0, site);
        }
        if (save({ ...layout, sites }, "Shortcut saved.")) dialog.close();
    } catch (error) {
        byId("form-message").textContent = error.message;
    }
};

byId("upload").onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    const submit = form.querySelector(".primary");
    submit.disabled = true;
    try {
        const bitmap = await createImageBitmap(file);
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 96 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        if (event.target.files[0] !== file) return;
        chosenIcon = canvas.toDataURL("image/png");
        showIconChoices();
        byId("form-message").textContent = "Uploaded icon selected.";
    } catch {
        byId("form-message").textContent = "Could not read that image. Try a PNG or JPEG.";
    } finally {
        submit.disabled = false;
    }
};

byId("edit").onclick = () => {
    editing = !editing;
    byId("edit").textContent = editing ? "Done" : "Edit layout";
    byId("edit").setAttribute("aria-pressed", String(editing));
    byId("tools").hidden = !editing;
    status.textContent = editing ? "Drag a group by its handle to reorder it. Drag a shortcut to move or pin it. Click a shortcut or provider to edit it." : "";
    refreshProviders();
    renderLibrary();
};
byId("add").onclick = () => openEditor();
byId("earlier").onclick = () => moveSelection(-1);
byId("later").onclick = () => moveSelection(1);
byId("cancel").onclick = () => dialog.close();
function refreshProviders(active = currentProvider()) {
    const selected = layout.providers.some(item => item.name === active) ? active : layout.provider;
    renderProviders(layout.providers, selected, editing ? openProviderEditor : null);
}

function openProviderEditor(provider) {
    originalProvider = provider;
    const fields = providerForm.elements;
    providerForm.reset();
    fields.name.value = provider?.name || "";
    fields.template.value = provider?.template || "";
    fields.icon.value = provider?.icon || "";
    fields.preferred.checked = !layout.providers.length || provider?.name === layout.provider;
    fields.preferred.disabled = fields.preferred.checked;
    fields.position.max = layout.providers.length + (provider ? 0 : 1);
    fields.position.value = provider ? layout.providers.indexOf(provider) + 1 : fields.position.max;
    byId("provider-title").textContent = provider ? "Edit search provider" : "Add search provider";
    byId("provider-message").textContent = "";
    byId("remove-provider").hidden = !provider;
    providerDialog.showModal();
}

byId("add-provider").onclick = () => openProviderEditor();
byId("cancel-provider").onclick = () => providerDialog.close();
providerForm.onsubmit = event => {
    event.preventDefault();
    const fields = providerForm.elements;
    const provider = {
        name: fields.name.value.trim(),
        template: fields.template.value.trim(),
        icon: fields.icon.value.trim()
    };
    const providers = layout.providers.filter(item => item !== originalProvider);
    try {
        validateProvider(provider);
        if (providers.some(item => item.name.toLowerCase() === provider.name.toLowerCase())) {
            throw new Error("Choose a different provider name.");
        }
    } catch (error) {
        byId("provider-message").textContent = error.message;
        return;
    }
    providers.splice(fields.position.valueAsNumber - 1, 0, provider);
    const preferred = fields.preferred.checked ? provider.name : layout.provider;
    const active = originalProvider?.name === currentProvider() ? provider.name : currentProvider();
    if (save({ ...layout, providers, provider: preferred }, "Search provider saved.")) {
        refreshProviders(active);
        providerDialog.close();
    } else {
        byId("provider-message").textContent = status.textContent;
    }
};
byId("remove-provider").onclick = () => {
    if (!confirm("Remove " + originalProvider.name + " from this browser’s search providers?")) return;
    const providers = layout.providers.filter(item => item !== originalProvider);
    const preferred = layout.provider === originalProvider.name ? providers[0]?.name || "" : layout.provider;
    if (save({ ...layout, providers, provider: preferred }, "Search provider removed.")) {
        refreshProviders();
        providerDialog.close();
    } else {
        byId("provider-message").textContent = status.textContent;
    }
};

byId("remove").onclick = () => {
    const index = layout.sites.findIndex(site => site.id === selectedId);
    const removed = layout.sites[index];
    if (save({ ...layout, sites: layout.sites.filter(site => site.id !== selectedId) }, "Shortcut removed.")) {
        previousRemoval = { site: removed, index };
        byId("undo").hidden = false;
        dialog.close();
    }
};
byId("undo").onclick = () => {
    const sites = layout.sites.slice();
    sites.splice(previousRemoval.index, 0, previousRemoval.site);
    if (save({ ...layout, sites }, "Shortcut restored.")) byId("undo").hidden = true;
};

byId("export").onclick = () => {
    const blob = new Blob([JSON.stringify(layout, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "newtab-layout.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
byId("import").onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
        const imported = readLayout(await file.text());
        if (confirm("Replace this browser’s layout with the imported layout?") && save(imported, "Layout imported.")) {
            refreshProviders(imported.provider);
            byId("undo").hidden = true;
        }
    } catch {
        status.textContent = "Could not import this file. Choose a valid NewTab layout export.";
    }
    event.target.value = "";
};

async function start() {
    let saved;
    try {
        const json = localStorage.getItem(storageKey);
        if (json) saved = readLayout(json);
    } catch {
        status.textContent = "Could not read this browser’s saved layout.";
    }
    initializeSearch(saved?.providers ?? defaultProviders, saved?.provider);
    for (const provider of defaultProviders) artwork.set(provider.icon, provider.name);
    if (saved) {
        layout = saved;
        renderLibrary();
        byId("edit").disabled = false;
    }
    try {
        const response = await fetch(defaultsPath);
        if (!response.ok) throw new Error("Could not load shortcuts.");
        const defaults = await response.json();
        for (const site of defaults) artwork.set(site.icon, site.name);
        if (!saved) layout = initialLayout(defaults);
    } catch {
        if (!saved) {
            status.textContent = "Could not load the default shortcuts. Reload to try again.";
            return;
        }
    }
    renderLibrary();
    byId("edit").disabled = false;
}

window.addEventListener("storage", event => {
    if (event.key === storageKey && event.newValue) {
        try {
            layout = readLayout(event.newValue);
            if (dialog.open) dialog.close();
            if (providerDialog.open) providerDialog.close();
            refreshProviders();
            byId("undo").hidden = true;
            byId("edit").disabled = false;
            renderLibrary();
            status.textContent = "Layout updated in another tab.";
        } catch {
            status.textContent = "Could not read the layout from another tab.";
        }
    }
});
start();

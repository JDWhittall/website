import { defaultProviders } from "./providers.js";

const form = document.querySelector("#search");
const query = document.querySelector("#query");
const toolbar = document.querySelector("#providers");
let providers = defaultProviders;
let selected = 0;
let editProvider;

export function currentProvider() {
    return providers[selected]?.name || "";
}

function setIcon(image, provider) {
    image.alt = "";
    image.hidden = false;
    image.onerror = () => { image.hidden = true; };
    image.src = provider.icon || new URL("/favicon.ico", provider.template).href;
}

export function selectProvider(name) {
    selected = Math.max(0, providers.findIndex(provider => provider.name === name));
    const provider = providers[selected];
    if (!provider) return;
    query.placeholder = "Search " + provider.name;
    query.setAttribute("aria-label", query.placeholder);
    setIcon(document.querySelector("#search-icon"), provider);
    Array.from(toolbar.children).forEach((button, index) => {
        button.setAttribute("aria-pressed", String(index === selected));
    });
}

export function renderProviders(list, selectedName, onEdit) {
    providers = list;
    editProvider = onEdit;
    toolbar.replaceChildren();
    toolbar.closest("section").hidden = !providers.length;
    for (const provider of providers) {
        const button = document.createElement("button");
        const icon = document.createElement("img");
        setIcon(icon, provider);
        button.append(icon, provider.name);
        button.onclick = () => {
            if (editProvider) {
                editProvider(provider);
            } else {
                selectProvider(provider.name);
                query.focus();
            }
        };
        toolbar.append(button);
    }
    selectProvider(selectedName);
}

export function initializeSearch(list, defaultName) {
    renderProviders(list, defaultName);
    form.onsubmit = event => {
        event.preventDefault();
        const provider = providers[selected];
        if (provider) location.assign(provider.template.replaceAll("{query}", encodeURIComponent(query.value)));
    };
    document.addEventListener("keydown", event => {
        if (!providers.length || event.isComposing || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
            || event.getModifierState("AltGraph") || document.querySelector("dialog[open]")) return;
        const key = event.key.toLowerCase();
        if (key !== "q" && key !== "e") return;
        event.preventDefault();
        if (event.repeat) return;
        const direction = key === "e" ? 1 : -1;
        const next = (selected + direction + providers.length) % providers.length;
        selectProvider(providers[next].name);
        query.focus();
    });
    if (providers.length && matchMedia("(pointer: fine)").matches) query.focus();
}

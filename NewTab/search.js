// Add a provider here to give it a button and a place in the keyboard cycle.
export const providers = [
    { name: "Google", action: "https://www.google.com/search", parameter: "q", icon: "GoogleG_256.png" },
    { name: "OSRS Wiki", action: "https://oldschool.runescape.wiki/", parameter: "search", icon: "oswiki.png" },
    { name: "Minecraft Wiki", action: "https://minecraft.wiki/", parameter: "search", icon: "mcwiki_textless.png" },
    { name: "Wowhead", action: "https://www.wowhead.com/search", parameter: "q", icon: "wowhead-rocket-512.png" },
    { name: "Warcraft Wiki", action: "https://warcraft.wiki.gg/", parameter: "search", icon: "Warcraft_Wiki_icon.png" }
];

const form = document.querySelector("#search");
const query = document.querySelector("#query");
const toolbar = document.querySelector("#providers");
let selected = 0;

export function currentProvider() {
    return providers[selected].name;
}

export function selectProvider(name) {
    selected = Math.max(0, providers.findIndex(provider => provider.name === name));
    const provider = providers[selected];
    form.action = provider.action;
    query.name = provider.parameter;
    query.placeholder = "Search " + provider.name;
    query.setAttribute("aria-label", query.placeholder);
    document.querySelector("#search-icon").src = "/resources/Icons/" + provider.icon;
    Array.from(toolbar.children).forEach((button, index) => {
        button.setAttribute("aria-pressed", String(index === selected));
    });
}

export function initializeSearch(defaultName) {
    for (const provider of providers) {
        const button = document.createElement("button");
        const icon = document.createElement("img");
        icon.alt = "";
        icon.src = "/resources/Icons/" + provider.icon;
        button.append(icon, provider.name);
        button.onclick = () => {
            selectProvider(provider.name);
            query.focus();
        };
        toolbar.append(button);
    }
    selectProvider(defaultName);
    document.addEventListener("keydown", event => {
        if (event.isComposing || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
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
    if (matchMedia("(pointer: fine)").matches) query.focus();
}

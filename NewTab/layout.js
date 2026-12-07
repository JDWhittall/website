// This file also defines the format used by Export layout and Import layout.
import { defaultProviders, validateProvider } from "./providers.js";

export const storageKey = "newtab.layout.v1";
export const defaultsPath = "/data/frequently-accessed-sites.json";

export function websiteURL(value) {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol)) throw new Error("Use an HTTP or HTTPS website address.");
    return url;
}

function validIcon(icon) {
    if (!icon || icon.startsWith("/resources/Icons/")) return true;
    if (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(icon)) return true;
    return Boolean(websiteURL(icon));
}

export function readLayout(json) {
    const layout = JSON.parse(json);
    if (layout?.version !== 1 || !Array.isArray(layout.sites) || !Array.isArray(layout.collapsed)
        || !layout.collapsed.every(name => typeof name === "string") || typeof layout.provider !== "string") {
        throw new Error("Choose a NewTab layout export.");
    }
    const ids = new Set();
    if (layout.groupOrder === undefined) layout.groupOrder = [];
    if (!Array.isArray(layout.groupOrder) || !layout.groupOrder.every(name => typeof name === "string")) {
        throw new Error("Invalid group order.");
    }
    if (layout.wideGroups === undefined) layout.wideGroups = [];
    if (!Array.isArray(layout.wideGroups) || !layout.wideGroups.every(name => typeof name === "string")) {
        throw new Error("Invalid group widths.");
    }
    for (const site of layout.sites) {
        if (!site || !["id", "name", "url", "group", "icon"].every(key => typeof site[key] === "string")
            || !site.id || ids.has(site.id) || !site.name.trim() || typeof site.pinned !== "boolean"
            || (!site.pinned && !site.group.trim()) || !websiteURL(site.url) || !validIcon(site.icon)) {
            throw new Error("The layout contains an invalid shortcut.");
        }
        ids.add(site.id);
    }
    // Older backups only stored the default provider's name.
    if (layout.providers === undefined) layout.providers = defaultProviders.slice();
    if (!Array.isArray(layout.providers)) throw new Error("Invalid search provider list.");
    const names = new Set();
    for (const provider of layout.providers) {
        validateProvider(provider);
        const name = provider.name.toLowerCase();
        if (names.has(name)) throw new Error("Search provider names must be unique.");
        names.add(name);
    }
    if (!layout.providers.some(item => item.name === layout.provider)) {
        layout.provider = layout.providers[0]?.name || "";
    }
    return layout;
}

export function initialLayout(defaultSites) {
    return {
        version: 1,
        provider: "Google",
        providers: defaultProviders.slice(),
        collapsed: [],
        wideGroups: [],
        groupOrder: [],
        sites: defaultSites.map(site => ({
            id: site.slug, name: site.name, url: site.url, icon: site.icon, group: "", pinned: true
        }))
    };
}

// Search templates use {query} wherever a site expects the encoded search text.
export const defaultProviders = [
    { name: "Google", template: "https://www.google.com/search?q={query}", icon: "/resources/Icons/GoogleG_256.png" },
    { name: "OSRS Wiki", template: "https://oldschool.runescape.wiki/?search={query}", icon: "/resources/Icons/oswiki.png" },
    { name: "Minecraft Wiki", template: "https://minecraft.wiki/?search={query}", icon: "/resources/Icons/mcwiki_textless.png" },
    { name: "Wowhead", template: "https://www.wowhead.com/search?q={query}", icon: "/resources/Icons/wowhead-rocket-512.png" },
    { name: "Warcraft Wiki", template: "https://warcraft.wiki.gg/?search={query}", icon: "/resources/Icons/Warcraft_Wiki_icon.png" }
];

export function validateProvider(provider) {
    if (!provider || typeof provider.name !== "string" || !provider.name.trim()
        || typeof provider.template !== "string" || typeof provider.icon !== "string") {
        throw new Error("Enter a provider name and search URL.");
    }
    if (!/^https?:\/\/[^/?#{}]+[/?#]/i.test(provider.template) || !provider.template.includes("{query}")) {
        throw new Error("Use an HTTP or HTTPS search URL with {query} in place of the search text.");
    }
    new URL(provider.template);
    if (provider.icon && !provider.icon.startsWith("/resources/Icons/")
        && !["https:", "http:"].includes(new URL(provider.icon).protocol)) {
        throw new Error("Use an HTTP or HTTPS icon address.");
    }
}

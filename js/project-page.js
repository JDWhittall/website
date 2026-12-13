const root = document.getElementById("project-content");
const slug = document.querySelector("main").dataset.project;

function addText(id, text) {
    if (!text) return;
    const section = document.getElementById(id);
    section.insertAdjacentHTML("beforeend", ContentLoader.paragraphsToHtml(text));
    section.hidden = false;
}

function addPlayLinks(project) {
    const container = document.getElementById("play-links");
    for (const link of project.play_links || []) {
        const anchor = document.createElement("a");
        anchor.href = link.url;
        if (anchor.origin === location.origin && anchor.pathname.endsWith(".rar")) {
            anchor.download = "";
            anchor.textContent = "Download " + project.title + " (.rar)";
        } else {
            anchor.target = "_blank";
            anchor.rel = "noopener noreferrer";
            anchor.textContent = "Play on " + link.label;
        }
        container.append(anchor);
        container.hidden = false;
    }
}

function addTrailer(project) {
    if (!project.trailer_embed) return;
    // Preserve the player URL and permissions while letting the stylesheet size it.
    const embed = new DOMParser().parseFromString(project.trailer_embed, "text/html");
    const player = embed.querySelector("iframe");
    if (!player) return;
    player.removeAttribute("style");
    player.removeAttribute("width");
    player.removeAttribute("height");
    player.title = project.title + " trailer";
    const trailer = document.getElementById("project-trailer");
    trailer.append(player);
    trailer.hidden = false;
}

function addGallery(project) {
    const gallery = document.getElementById("project-gallery");
    const images = (project.gallery || []).map((src, index) => ({
        src, alt: project.title + " screenshot " + (index + 1)
    }));
    // Lead with gameplay where available, followed by the cover and remaining shots.
    if (project.cover_image) {
        images.splice(1, 0, { src: project.cover_image, alt: project.title + " cover" });
    }
    for (const {src, alt} of images) {
        const link = document.createElement("a");
        link.href = src;
        const image = document.createElement("img");
        image.src = src;
        image.alt = alt;
        link.append(image);
        gallery.append(link);
    }
}

async function loadProject() {
    const [response, project] = await Promise.all([
        fetch("/external/project-page.html"),
        ContentLoader.getBySlug("projects", slug)
    ]);
    if (!response.ok || !project) throw new Error("Missing project template or data for " + slug);

    root.innerHTML = await response.text();
    document.querySelector("h1").textContent = project.title;
    addText("project-info", project.info);
    addText("project-about", project.about);
    addText("project-controls", project.controls);
    addPlayLinks(project);
    addGallery(project);
    addTrailer(project);
}

loadProject().catch(error => {
    console.error(error);
    root.textContent = "Couldn’t load the game details. Please reload the page to try again.";
});

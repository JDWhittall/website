// Keep the navigation links usable even before the portrait and icons load.
const navigation = document.querySelector('nav[aria-label="Portfolio"]');
navigation.insertAdjacentHTML("beforebegin", `
        <a class="profile" href="/">
            <img src="/resources/profile.jpg" width="128" height="128" alt="">
            <span>Josh Whittall<small>Games programmer</small></span>
        </a>
`);
navigation.querySelector('[href="/"]').insertAdjacentHTML("afterbegin", `
    <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m3 10 9-8 9 8v11h-6v-8H9v8H3z"/>
    </svg>
`);
navigation.querySelector('[href="/projects/"]').insertAdjacentHTML("afterbegin", `
    <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/>
    </svg>
`);
navigation.querySelector('[href="/lab/"]').insertAdjacentHTML("afterbegin", `
    <svg aria-hidden="true"><use href="/lab/icons.svg#flask"/></svg>
`);

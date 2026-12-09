// Pre-render step: generate listing HTML + live stats from data/*.json.
//
// Runs on the Deno engine bundled with Quarto, so no Python is needed:
//   quarto run scripts/build_includes.ts
//
// Edit data/*.json to add publications/media/quotes/talks/blogs — numbering,
// counts and the homepage "Recent research" list update automatically.
// New entries go at the TOP of the relevant JSON array.

type Item = Record<string, any>;

const ROOT = decodeURIComponent(new URL("..", import.meta.url).pathname);
const DATA = `${ROOT}data/`;
const INC = `${ROOT}_includes/`;
Deno.mkdirSync(INC, { recursive: true });

function exists(path: string): boolean {
  try {
    Deno.statSync(path);
    return true;
  } catch {
    return false;
  }
}

function load(name: string): Item[] {
  const path = `${DATA}${name}.json`;
  return exists(path) ? JSON.parse(Deno.readTextFileSync(path)) : [];
}

function esc(s: unknown): string {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

// Wrap in a pandoc raw-html block so markdown parsing never touches it.
function raw(content: string): string {
  return "```{=html}\n" + content + "\n```\n";
}

function write(name: string, content: string) {
  Deno.writeTextFileSync(`${INC}${name}`, raw(content));
}

const ARROW = '<span class="arrow" aria-hidden="true">&#8599;</span>';
const LOAD_MORE =
  '<div class="load-more-wrap"><button class="load-more" type="button">Load more</button></div>';

function pubList(items: Item[], listId: string, visible = 20): string {
  const out = [`<ol class="pub-list" id="${listId}">`];
  items.forEach((it, idx) => {
    const i = idx + 1;
    const hid = i > visible ? " hidden" : "";
    let when = "";
    if (it.date) when = `<span class="year">${esc(it.date)}</span>`;
    else if (it.year) when = `<span class="year">${esc(it.year)}</span>`;
    out.push(
      `<li class="pub-card${hid}"><span class="pub-number">${String(i).padStart(2, "0")}</span>` +
        `<div class="pub-info"><h3><a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.title)}${ARROW}</a></h3>` +
        `<div class="pub-meta"><span>${esc(it.source)}</span>${when}</div></div></li>`,
    );
  });
  out.push("</ol>");
  if (items.length > visible) out.push(LOAD_MORE);
  return out.join("\n");
}

function mediaGrid(items: Item[]): string {
  const out = ['<div class="media-grid" id="media-list">'];
  items.forEach((it, idx) => {
    const hid = idx + 1 > 12 ? " hidden" : "";
    const badge = it.type || "video";
    let thumb = "";
    if (it.thumbnail) {
      thumb = `<img class="thumb-img" src="${esc(it.thumbnail)}" alt="" loading="lazy">`;
    } else if (it.youtube_id) {
      thumb = `<img class="thumb-img" src="https://img.youtube.com/vi/${esc(it.youtube_id)}/hqdefault.jpg" alt="" loading="lazy">`;
    }
    out.push(
      `<a class="media-card${hid}" href="${esc(it.url)}" target="_blank" rel="noopener">` +
        `<div class="media-thumb">${thumb}<div class="play-icon">&#9654;</div>` +
        `<span class="type-badge ${esc(badge)}">${esc(badge.charAt(0).toUpperCase() + badge.slice(1))}</span></div>` +
        `<div class="media-body"><h3>${esc(it.title)}</h3>` +
        `<div class="source">${esc(it.source)}</div></div></a>`,
    );
  });
  out.push("</div>");
  if (items.length > 12) out.push(LOAD_MORE);
  return out.join("\n");
}

function quotesGrid(items: Item[]): string {
  const out = ['<div class="quotes-grid" id="quotes-list">'];
  items.forEach((it, idx) => {
    const hid = idx + 1 > 12 ? " hidden" : "";
    out.push(
      `<a class="quote-card${hid}" href="${esc(it.url)}" target="_blank" rel="noopener">` +
        `<h3>${esc(it.title)}</h3><div class="source">${esc(it.source)}</div></a>`,
    );
  });
  out.push("</div>");
  if (items.length > 12) out.push(LOAD_MORE);
  return out.join("\n");
}

function talksGrid(items: Item[]): string {
  const out = ['<div class="talks-grid">'];
  for (const it of items) {
    const ph = it.placeholder ? " placeholder" : "";
    let photo = "";
    if (it.photo) {
      photo = `<img src="${esc(it.photo)}" alt="" loading="lazy">`;
    } else if (it.youtube_id) {
      photo = `<img src="https://img.youtube.com/vi/${esc(it.youtube_id)}/hqdefault.jpg" alt="" loading="lazy">`;
    }
    const open = it.url ? `<a class="talk-link" href="${esc(it.url)}" target="_blank" rel="noopener">` : "";
    const close = it.url ? "</a>" : "";
    out.push(
      `<article class="talk-card${ph}">${open}` +
        `<div class="talk-photo">${photo}<span class="talk-badge">${esc(it.badge || "Talk")}</span></div>` +
        `<div class="talk-body"><div class="talk-meta"><span class="talk-venue">${esc(it.venue)}</span>` +
        `<span class="talk-date">${esc(it.date)}</span></div>` +
        `<h3>${esc(it.title)}</h3><p>${esc(it.description)}</p></div>${close}</article>`,
    );
  }
  out.push("</div>");
  return out.join("\n");
}

// Homepage "Recent research": newest op-eds, papers and blogs, tagged by kind.
function recentList(short: Item[], long: Item[], blogs: Item[]): string {
  const rows: [string, Item][] = [
    ...short.slice(0, 3).map((it): [string, Item] => ["Op-ed", it]),
    ...long.slice(0, 2).map((it): [string, Item] => ["Research", it]),
    ...blogs.slice(0, 2).map((it): [string, Item] => ["Blog", it]),
  ];
  const out = ['<ul class="recent-list">'];
  for (const [kind, it] of rows) {
    const when = it.date ? ` &middot; ${esc(it.date)}` : "";
    out.push(
      `<li><a href="${esc(it.url)}" target="_blank" rel="noopener">` +
        `<span class="recent-kind">${kind}</span>` +
        `<span class="recent-title">${esc(it.title)}${ARROW}</span>` +
        `<span class="recent-source">${esc(it.source)}${when}</span></a></li>`,
    );
  }
  out.push("</ul>");
  return out.join("\n");
}

const short = load("shortform");
const long = load("longform");
const media = load("media");
const quotes = load("quotes");
const talks = load("talks");
const blogs = load("blogs");

write("shortform.html", pubList(short, "short-form-list"));
write("longform.html", pubList(long, "long-form-list"));
write("blogs.html", pubList(blogs, "blog-list"));
write("media.html", mediaGrid(media));
write("quotes.html", quotesGrid(quotes));
write("talks.html", talksGrid(talks));
write("latest.html", recentList(short, long, blogs));

// Live stats for the homepage bio column
write(
  "herostats.html",
  '<dl class="hero-stats">' +
    `<div class="stat"><dt>Papers</dt><dd>${long.length}</dd></div>` +
    `<div class="stat"><dt>Articles</dt><dd>${short.length}</dd></div>` +
    `<div class="stat"><dt>Blogs</dt><dd>${blogs.length}</dd></div>` +
    `<div class="stat"><dt>Media</dt><dd>${media.length + quotes.length}</dd></div>` +
    "</dl>",
);

console.log(
  `includes built: short=${short.length} long=${long.length} blogs=${blogs.length} ` +
    `media=${media.length} quotes=${quotes.length} talks=${talks.length}`,
);

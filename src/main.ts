import "@fontsource-variable/dm-sans";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "./style.css";
import { setup, cover } from "./photos";
import data from "./data/recipes.json";

type Recipe = (typeof data)[number];
const origin = "https://recepti-rho.vercel.app";
const main = document.querySelector("main")!;
const dialog = document.querySelector("dialog")!;
const get = (id: string) => document.getElementById(id)!;
const path = (r: Recipe) => "/recepti/" + r.slug;
const image = (r: Recipe) => cover(r.id, r.slug);
const icon = (d: string) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const share = icon("M12 15V2m-5 5 5-5 5 5M6 10H4v11h16V10h-2");
const clock = icon("M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2");
const close = icon("M6 6l12 12M18 6 6 18");
const back = icon("M21 12H3m8-8-8 8 8 8");
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const duration = (m: number) =>
  [m >= 60 && Math.floor(m / 60) + " h", m % 60 && (m % 60) + " min"]
    .filter(Boolean)
    .join(" ");
function info(r: Recipe) {
  const baking = r.notes
    ?.find((n) => n.startsWith("Peka:"))
    ?.split(" pri ")[0]
    .replace("minut", "min");
  return [
    r.cookMinutes ? "Peka: " + duration(r.cookMinutes) : baking,
    r.restMinutes && "Počitek: " + duration(r.restMinutes),
    r.yield,
  ].filter(Boolean) as string[];
}
function formatted(r: Recipe) {
  return [
    r.title,
    r.category,
    ...info(r),
    "",
    ...r.ingredients.flatMap((g) => [
      g.name,
      ...g.items.map((s) => "• " + s),
      "",
    ]),
    "Priprava",
    ...r.steps.map((s, i) => `${i + 1}. ${s}`),
    "",
    ...(r.notes || []),
    origin + path(r),
  ].join("\n");
}
function modal(title: string, html: string) {
  dialog.innerHTML = `<button id="close" aria-label="Zapri">${close}</button><h2 id="heading">${escape(title)}</h2>${html}`;
  get("close").onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (
      e.target === dialog &&
      !(
        e.clientX >= dialog.offsetLeft &&
        e.clientX <= dialog.offsetLeft + dialog.offsetWidth &&
        e.clientY >= dialog.offsetTop &&
        e.clientY <= dialog.offsetTop + dialog.offsetHeight
      )
    )
      dialog.close();
  };
  dialog.showModal();
}
get("install").onclick = () =>
  modal(
    "Na začetni zaslon",
    `<p>Na iPhonu odpri to stran v Safariju in tapni ${share} <b>Deli</b>.</p><p>Izberi <b>Dodaj na začetni zaslon</b>. Če je na voljo možnost <b>Odpri kot spletno aplikacijo</b>, jo vklopi in tapni <b>Dodaj</b>.</p>`,
  );
function sharing(r: Recipe) {
  const url = origin + path(r);
  modal(
    r.title,
    `${typeof navigator.share === "function" ? `<button class="primary" id="native">${share} Deli recept</button>` : ""}
    <button id="link">${icon("M10 14l4-4M7 11l-2 2a4 4 0 0 0 6 6l3-3M10 8l3-3a4 4 0 0 1 6 6l-2 2")} Kopiraj povezavo</button>
    <button id="copy">${icon("M9 8h11v14H9zM5 17H3V2h11v2")} Kopiraj celoten recept</button>
    <div role="status" id="status"></div>`,
  );
  const status = get("status");
  if (get("native"))
    get("native").onclick = async () => {
      try {
        await navigator.share({ title: r.title, url });
        dialog.close();
      } catch (e) {
        if ((e as Error).name !== "AbortError")
          status.textContent = "Deljenje ni uspelo. Kopiraj povezavo.";
      }
    };
  async function copy(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = message;
    } catch {
      status.innerHTML =
        'Označeno besedilo kopiraj ročno.<textarea readonly aria-label="Besedilo za kopiranje"></textarea>';
      const field = status.querySelector("textarea")!;
      field.value = value;
      field.focus();
      field.select();
    }
  }
  get("link").onclick = () => copy(url, "Povezava je kopirana.");
  get("copy").onclick = () => copy(formatted(r), "Recept je kopiran.");
}

function collection() {
  const categories = [
    "Vsi",
    ...new Set(
      data.map((r) => r.category).sort((a, b) => a.localeCompare(b, "sl")),
    ),
  ];
  const recipes = data.map((r) => ({
    r,
    search: fold([r.title, ...r.ingredients.flatMap((g) => g.items)].join(" ")),
  }));
  main.innerHTML = `<section class="intro">
    <h1>Moji <i>najljubši</i> recepti<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 41C6 31 0 7 11 5Q19 3 21 21C44 -9 58 16 10 41Z"/></svg></h1>
    <label>${icon("M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5")}
    <input type="search" aria-label="Išči po imenu ali sestavinah" placeholder="Išči po imenu ali sestavinah …"></label>
    </section>
    <nav aria-label="Kategorije">${categories.map((c) => `<button>${escape(c)}</button>`).join("")}</nav>
    <div class="grid"></div>`;
  const input = main.querySelector("input")!;
  const grid = main.querySelector(".grid")!;
  const buttons = main.querySelectorAll<HTMLButtonElement>("nav button");
  let category = history.state?.category || 0;
  input.value = history.state?.query || "";
  function render() {
    history.replaceState({ category, query: input.value }, "");
    buttons.forEach((b, i) =>
      b.setAttribute("aria-pressed", String(i === category)),
    );
    const words = fold(input.value.trim()).split(/\s+/);
    const matches = recipes.filter(
      ({ r, search }) =>
        (!category || categories[category] === r.category) &&
        words.every((w) => search.includes(w)),
    );
    grid.innerHTML = matches
      .map(
        ({ r }, i) => `<article>
      <a href="${path(r)}"><div class="cover" data-recipe="${r.id}"><img ${i > 3 ? 'loading="lazy"' : ""} src="${image(r)}" alt=""></div>
      <div class="meta"><span>${escape(r.category)}</span>${info(r)[0] ? `<small>${clock}${escape(info(r)[0])}</small>` : ""}</div>
      <h2>${escape(r.title)}</h2></a>
      <button aria-label="Deli recept – ${escape(r.title)}">${share}</button>
    </article>`,
      )
      .join("");
    grid
      .querySelectorAll("button")
      .forEach((b, i) => (b.onclick = () => sharing(matches[i].r)));
    if (!matches.length) {
      grid.innerHTML =
        '<section><h2>Ni zadetkov</h2><p>Poskusi z drugo sestavino ali kategorijo.</p><button class="primary">Prikaži vse recepte</button></section>';
      grid.querySelector("button")!.onclick = () => {
        input.value = "";
        buttons[0].click();
      };
    }
  }
  buttons.forEach(
    (b, i) =>
      (b.onclick = () => {
        category = i;
        render();
        b.scrollIntoView({ block: "nearest", inline: "nearest" });
      }),
  );
  input.oninput = render;
  render();
  buttons[category]?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function detail(r: Recipe) {
  document.title = r.title + " · Nana's Recipes";
  main.innerHTML = `<div class="toolbar"><a href="/" id="back">${back} Vsi recepti</a><button class="primary" id="share">${share} Deli recept</button></div>
    <section class="hero"><div class="cover" data-recipe="${r.id}"><img src="${image(r)}" alt=""></div>
    <div><span>${escape(r.category)}</span><h1>${escape(r.title)}</h1>
    ${info(r)
      .map((s) => `<p>${escape(s)}</p>`)
      .join("")}</div></section>
    <div class="recipe"><section><h2>Sestavine</h2>
    ${r.ingredients
      .map(
        (g) => `${g.name === "Sestavine" ? "" : `<h3>${escape(g.name)}</h3>`}
    ${g.items.map((item) => `<label><input type="checkbox"><span>${escape(item)}</span></label>`).join("")}`,
      )
      .join("")}</section>
    <section><h2>Priprava</h2><ol>${r.steps.map((s) => `<li>${escape(s)}</li>`).join("")}</ol>
    ${r.notes ? `<aside><h3>Opombe</h3>${r.notes.map((s) => `<p>${escape(s)}</p>`).join("")}</aside>` : ""}</section></div>`;
  get("share").onclick = () => sharing(r);
  if (document.referrer === location.origin + "/")
    get("back").onclick = (e) => {
      e.preventDefault();
      history.back();
    };
}
main.addEventListener(
  "error",
  (e) => {
    if (e.target instanceof HTMLImageElement) e.target.hidden = true;
  },
  true,
);
const recipe = data.find(
  (r) => path(r) === location.pathname.replace(/\/$/, ""),
);
if (recipe) detail(recipe);
else collection();
setup(recipe, modal);
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("/sw.js")
    .then((reg) => {
      const refresh = () => reg.update().catch(() => {});
      window.addEventListener("online", refresh);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) refresh();
      });
    })
    .catch(() => {});
}

import "./settings.css";
const url = import.meta.env.VITE_SUPABASE_URL;
const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const storage = url + "/storage/v1/object/";
const bucket = "nana-photos";
const table = url + "/rest/v1/recipe_photos";
const offline = "Za urejanje fotografij potrebuješ internetno povezavo.";
const get = (id: string) => document.getElementById(id)!;
const panel = document.querySelector("dialog")!;
type Gallery = {
  recipe_id: string;
  photos: string[];
  cover: string | null;
  hidden: boolean;
  revision?: string;
};
type Recipe = { id: string; slug: string; title: string };
type Modal = (title: string, html: string) => void;
let recipe: Recipe | undefined, modal: Modal;
let account = "",
  busy = false,
  request = 0;
let galleries: Gallery[] = [];
try {
  galleries = JSON.parse(localStorage.getItem("galleries") || "[]");
} catch {}
function gallery(id: string): Gallery {
  return (
    galleries.find((g) => g.recipe_id === id) ?? {
      recipe_id: id,
      photos: [],
      cover: null,
      hidden: false,
    }
  );
}
const original = (slug: string) => "/photos/" + slug + ".webp";
const path = (id: string, key: string, thumb = false) =>
  id + "/" + key + (thumb ? "-thumb" : "") + ".jpg";
const remote = (id: string, key: string, thumb = false) =>
  storage + "public/" + bucket + "/" + path(id, key, thumb);
const active = (g: Gallery) => g.cover ?? (g.hidden ? g.photos[0] : null);
export function cover(id: string, slug: string) {
  const g = gallery(id),
    key = active(g);
  return key ? remote(id, key, true) : g.hidden ? "/book.svg" : original(slug);
}
function items(r: Recipe, g: Gallery) {
  return [...g.photos, ...(g.hidden ? [] : [""])].map((key) => ({
    full: key ? remote(r.id, key) : original(r.slug),
    small: key ? remote(r.id, key, true) : original(r.slug),
    key,
  }));
}
function show(index: number) {
  const r = recipe!,
    list = items(r, gallery(r.id));
  if (!list[index]) return;
  modal(
    r.title,
    `<img id="large" src="${list[index].full}" alt="Fotografija ${index + 1}"><div class="actions"><button id="prev">← Prejšnja</button>${index + 1} / ${list.length}<button id="next">Naslednja →</button></div>`,
  );
  panel.classList.add("viewer");
  panel.onclose = () => panel.classList.remove("viewer");
  get("prev").onclick = () => show((index + list.length - 1) % list.length);
  get("next").onclick = () => show((index + 1) % list.length);
  get("large").onerror = () => {
    get("large").onerror = null;
    (get("large") as HTMLImageElement).src = list[index].small;
  };
}
function display() {
  document.querySelectorAll<HTMLElement>(".grid .cover").forEach((el) => {
    const id = el.dataset.recipe!,
      slug = el.closest("a")!.pathname.split("/").pop()!;
    const img = el.querySelector("img")!,
      src = cover(id, slug);
    if (img.getAttribute("src") !== src) {
      img.hidden = false;
      img.src = src;
    }
  });
  if (!recipe) return;
  const r = recipe,
    g = gallery(r.id),
    list = items(r, g);
  const box = document.querySelector(".hero .cover")!;
  const selected = Math.max(
    0,
    list.findIndex((x) => x.key === (active(g) || "")),
  );
  box.innerHTML = list.length
    ? `<button aria-label="Povečaj fotografijo"><img src="${list[selected].full}" alt=""></button>`
    : "";
  const strip = get("gallery");
  strip.innerHTML =
    (list.length > 1
      ? `<div class="strip">${list.map((x, i) => `<button aria-label="Fotografija ${i + 1}" aria-pressed="${i === selected}"><img loading="lazy" src="${x.small}" alt=""></button>`).join("")}</div>`
      : "") + (account ? `<button id="manage">Uredi fotografije</button>` : "");
  if (list.length) box.querySelector("button")!.onclick = () => show(selected);
  strip
    .querySelectorAll<HTMLButtonElement>(".strip button")
    .forEach((b, i) => (b.onclick = () => show(i)));
  if (get("manage")) get("manage").onclick = manage;
}
function remember() {
  try {
    localStorage.setItem("galleries", JSON.stringify(galleries));
  } catch {}
  display();
  if ("caches" in window)
    caches
      .open("nana-public-photos")
      .then(async (cache) => {
        const keep = new Set(
          galleries.flatMap((g) =>
            g.photos.flatMap((k) => [
              remote(g.recipe_id, k),
              remote(g.recipe_id, k, true),
            ]),
          ),
        );
        for (const req of await cache.keys())
          if (!keep.has(req.url)) await cache.delete(req);
      })
      .catch(() => {});
}
async function sync() {
  if (!url || busy || !navigator.onLine) return;
  const current = ++request;
  try {
    const res = await fetch(table + "?select=*", {
      headers: { apikey },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return;
    const rows = await res.json();
    if (current !== request || busy) return;
    galleries = rows;
    remember();
  } catch {
    /* Keep the last successful gallery offline. */
  }
}
const modes = { light: "Svetli", dark: "Temni", system: "Sistemski" };
const colors = {
  rose: ["Rožnata", "#e8a4b0"],
  sage: ["Zelena", "#9cbca3"],
  blue: ["Modra", "#98bde6"],
  lilac: ["Vijolična", "#c7abe3"],
  sand: ["Bež", "#d7bb96"],
};
function settings() {
  modal(
    "Nastavitve",
    `<h3>Videz</h3><div class="modes">${Object.entries(modes)
      .map(([key, title]) => `<button data-mode="${key}">${title}</button>`)
      .join("")}</div>
 <h3>Barvna paleta</h3><div class="swatches">${Object.entries(colors)
   .map(
     ([key, [title, color]]) =>
       `<button data-palette="${key}"><b aria-hidden="true" style="--sample:${color}"></b>${title}</button>`,
   )
   .join("")}</div><div id="account"></div>`,
  );
  const root = document.documentElement.dataset;
  for (const prop of ["mode", "palette"]) {
    const buttons = panel.querySelectorAll<HTMLButtonElement>(
      "[data-" + prop + "]",
    );
    const mark = () =>
      buttons.forEach((b) => {
        const selected = b.dataset[prop] === root[prop];
        b.setAttribute("aria-pressed", String(selected));
        if (prop === "palette")
          b.querySelector("b")!.textContent = selected ? "✓" : "";
      });
    mark();
    buttons.forEach(
      (b) =>
        (b.onclick = () => {
          root[prop] = b.dataset[prop];
          try {
            localStorage.setItem(prop, root[prop]!);
          } catch {}
          dispatchEvent(new Event("appearance"));
          mark();
        }),
    );
  }
  login();
}
const auth = () => import("./auth");
const pending = "nana-auth-code-verifier";
const isCode = (s: string) =>
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);
let checking = false;
function signedIn(
  status: { email: string; denied?: boolean },
  announce = false,
) {
  account = status.email;
  display();
  if (status.denied || announce) {
    settings();
    login(
      status.denied
        ? "Ta račun nima dovoljenja za urejanje fotografij."
        : "Prijava je uspela. Prijava bo ostala shranjena v tej aplikaciji.",
    );
  } else if (get("account")) login();
  if (account) retryCleanup();
}
// Safari and an installed web app have separate storage. Only the app that
// started this sign-in has the PKCE verifier to redeem the single-use code.
function handoff(code: string) {
  modal(
    "Dokončaj prijavo",
    `<p>Če si prijavo začela v aplikaciji z začetnega zaslona, kopiraj kodo in se vrni v aplikacijo. V nastavitvah jo prilepi v polje »Koda za prijavo«.</p><p>Koda velja le kratek čas. Ne deli je z nikomer.</p><button id="copy-code" class="primary">Kopiraj kodo</button><p role="status"></p>`,
  );
  const button = get("copy-code");
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code);
      button.textContent = "Kopirano · vrni se v aplikacijo";
    } catch {
      const input = document.createElement("input");
      input.readOnly = true;
      input.value = code;
      button.after(input);
      input.select();
    }
  };
}
function login(note = "") {
  const section = get("account");
  if (!section) return;
  section.innerHTML =
    "<h3>Upravljanje fotografij</h3>" +
    (account
      ? '<p id="email"></p><button id="logout">Odjava</button>'
      : `<form id="email-form"><input type="email" placeholder="E-poštni naslov" required autocomplete="email" aria-label="E-poštni naslov"><button class="primary">Prijava po e-pošti</button></form><button id="google">Prijava z Googlom</button>`) +
    '<p role="status"></p>';
  const status = section.querySelector("p[role]")!;
  status.textContent = navigator.onLine ? note : offline;
  if (account) {
    get("email").textContent = account;
    get("logout").onclick = async () => {
      try {
        await (await auth()).logout();
      } catch {
        status.textContent = "Odjava ni uspela. Preveri povezavo.";
        return;
      }
      account = "";
      display();
      login("Odjava je uspela.");
    };
    return;
  }
  if (checking && !note) {
    status.textContent = "Preverjam prijavo …";
  }
  if (localStorage.getItem(pending)) {
    const form = document.createElement("form");
    form.innerHTML =
      '<input id="login-code" required aria-label="Koda za prijavo" placeholder="Koda za prijavo" autocomplete="off" autocapitalize="none" spellcheck="false"><button class="primary">Dokončaj prijavo</button>';
    section.querySelector("h3")!.after(form);
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (checking || !navigator.onLine) {
        status.textContent = offline;
        return;
      }
      const code = form.querySelector("input")!.value.trim();
      if (!isCode(code)) {
        status.textContent = "Prilepi celotno kodo iz Safarija.";
        return;
      }
      checking = true;
      status.textContent = "Preverjam prijavo …";
      try {
        const result = await (await auth()).finish(code);
        checking = false;
        signedIn(result, true);
      } catch {
        checking = false;
        login("Koda ni veljavna ali je potekla. Začni novo prijavo.");
      }
    };
  }
  async function start(email?: string) {
    if (!navigator.onLine) {
      status.textContent = offline;
      return;
    }
    status.textContent = "Prijava …";
    try {
      await (await auth()).signin(email);
      if (email)
        login(
          "Če je naslov odobren, odpri povezavo v e-pošti. Če sporočila ni, uporabi prijavo z Googlom.",
        );
    } catch {
      status.textContent =
        "Prijava ni uspela. Poskusi s potrjenim računom Google.";
    }
  }
  get("email-form").onsubmit = (e) => {
    e.preventDefault();
    start(
      section
        .querySelector<HTMLInputElement>("input[type=email]")!
        .value.trim(),
    );
  };
  get("google").onclick = () => start();
}
export function setup(r: Recipe | undefined, open: Modal) {
  modal = open;
  recipe = r;
  if (r)
    document
      .querySelector(".hero")!
      .insertAdjacentHTML("afterend", '<div id="gallery"></div>');
  get("settings").onclick = settings;
  document.querySelector("main")!.addEventListener(
    "error",
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.src.startsWith(storage))
        return;
      const id = img.closest<HTMLElement>("[data-recipe]")?.dataset.recipe;
      if (id) {
        const slug = img.closest("a")?.pathname.split("/").pop() || r!.slug;
        img.hidden = false;
        img.src = gallery(id).hidden ? "/book.svg" : original(slug);
      }
    },
    true,
  );
  const tint = () =>
    document
      .querySelector("meta[name=theme-color]")!
      .setAttribute(
        "content",
        getComputedStyle(document.documentElement).backgroundColor,
      );
  addEventListener("appearance", tint);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", tint);
  tint();
  display();
  const query = new URLSearchParams(location.search);
  let code = query.get("code");
  const flow = query.get("sb_flow_id") || undefined;
  if (code) {
    history.replaceState(history.state, "", location.pathname);
    if (!isCode(code)) code = null;
    else if (
      !localStorage.getItem(
        flow ? "nana-auth-flow-" + flow + "-code-verifier" : pending,
      )
    ) {
      handoff(code);
      code = null;
    }
  }
  const refresh = async () => {
    if (busy || checking) return;
    sync();
    try {
      if (!navigator.onLine) return;
      if (!code && !localStorage.getItem("nana-auth") && !account) {
        if (
          panel.open &&
          get("email-form") &&
          localStorage.getItem(pending) &&
          !get("login-code")
        )
          login();
        return;
      }
      checking = true;
      const a = await auth();
      const callback = code;
      code = null;
      const status = callback
        ? await a.finish(callback, flow)
        : await a.owner();
      checking = false;
      signedIn(status, !!callback);
    } catch {
      checking = false;
      if (query.has("code") && !panel.open) settings();
      if (get("account"))
        login(
          "Prijave ni bilo mogoče preveriti. Preveri povezavo in poskusi znova.",
        );
    }
  };
  addEventListener("pageshow", refresh);
  addEventListener("storage", (e) => {
    if (e.key === "nana-auth") refresh();
  });
  addEventListener("online", refresh);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  if (document.readyState === "complete") refresh();
}

// Queue paths before uploading. The database refuses deletion while a gallery still references them.
function queue(paths: string[], remove = false) {
  try {
    const set = new Set<string>(
      JSON.parse(localStorage.getItem("photo-cleanup") || "[]"),
    );
    paths.forEach((p) => (remove ? set.delete(p) : set.add(p)));
    localStorage.setItem("photo-cleanup", JSON.stringify([...set]));
  } catch {}
}
async function cleanup(paths: string[]) {
  if (!paths.length) return;
  try {
    const res = await fetch(storage + bucket, {
      method: "DELETE",
      headers: {
        ...(await (await auth()).headers()),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prefixes: paths }),
    });
    if (res.ok) queue(paths, true);
  } catch {}
}
function retryCleanup() {
  if (busy || !navigator.onLine) return;
  const paths: string[] = JSON.parse(
    localStorage.getItem("photo-cleanup") || "[]",
  );
  cleanup(
    paths.filter((p) => /^[a-z0-9-]+\/[a-f0-9-]{36}(-thumb)?\.jpg$/.test(p)),
  );
}
async function upload(file: Blob, name: string, progress: HTMLProgressElement) {
  const headers = await (await auth()).headers();
  const start = progress.value;
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", storage + bucket + "/" + name);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.setRequestHeader("Content-Type", "image/jpeg");
    xhr.timeout = 60000;
    xhr.upload.onprogress = (e) => {
      progress.value = start + e.loaded;
    };
    xhr.onerror = xhr.ontimeout = () => reject(Error());
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(Error());
    xhr.send(file);
  });
}
function manage() {
  if (busy || !account) return;
  const r = recipe!,
    g = structuredClone(gallery(r.id));
  const initial = structuredClone(g);
  const paths = (k: string) => [path(r.id, k), path(r.id, k, true)];
  modal(
    "Fotografije",
    `<p class="notice">Objavljene fotografije so javne. Vidijo jih lahko vsi obiskovalci.</p>
 <div role="status" id="message"></div>
 <div id="preview"></div><progress hidden></progress>
 <div class="actions"><button id="library" class="primary">Izberi slike</button><button id="camera">Fotografiraj</button></div>
 <input hidden id="files" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple>
 <input hidden id="capture" type="file" accept="image/*" capture="environment">
 <div id="confirm"></div>
 <div id="rows">${g.photos
   .map(
     (
       key,
       i,
     ) => `<div class="row"><img alt="Fotografija ${i + 1}" src="${remote(r.id, key, true)}">
 <button data-cover ${active(g) === key ? "disabled" : ""}>${active(g) === key ? "Naslovnica" : "Za naslovnico"}</button>
 <button aria-label="Premakni navzgor" data-up ${!i ? "disabled" : ""}>↑</button><button aria-label="Premakni navzdol" data-down ${i === g.photos.length - 1 ? "disabled" : ""}>↓</button>
 <div class="actions"><button data-replace>Zamenjaj</button><button data-delete>Odstrani</button></div></div>`,
   )
   .join("")}</div>
 <button id="hide">${g.hidden ? "Prikaži prvotno sliko" : "Skrij prvotno sliko"}</button>
 ${g.hidden || g.cover ? '<button id="restore">Povrni prvotno naslovnico</button>' : ""}`,
  );
  const message = get("message");
  const progress = panel.querySelector("progress")!;
  const files = get("files") as HTMLInputElement;
  const capture = get("capture") as HTMLInputElement;
  const previews: string[] = [];
  panel.onclose = () => {
    previews.forEach((p) => URL.revokeObjectURL(p));
    panel.onclose = null;
  };
  if (!navigator.onLine) message.textContent = offline;
  function lock(value: boolean) {
    busy = value;
    panel.querySelectorAll("button").forEach((b) => {
      if (value && !b.disabled) {
        b.disabled = true;
        b.dataset.locked = "1";
      } else if (!value && b.dataset.locked) {
        b.disabled = false;
        delete b.dataset.locked;
      }
    });
    panel.oncancel = value ? (e) => e.preventDefault() : null;
    if (value) panel.onclick = null;
  }
  type Prepared = Awaited<ReturnType<typeof import("./optimize").optimize>>;
  async function save(added: Prepared[] = [], replace?: string) {
    if (busy) return;
    if (!navigator.onLine) {
      message.textContent = offline;
      return;
    }
    lock(true);
    request++;

    const pending: string[] = [];
    let sent = false;
    try {
      message.textContent = "Shranjujem …";
      progress.hidden = !added.length;
      progress.max =
        added.reduce((n, x) => n + x.full.size + x.thumb.size, 0) || 1;
      for (const photo of added) {
        const key = crypto.randomUUID();
        const pair = paths(key);
        pending.push(...pair);
        queue(pair);
        await upload(photo.full, pair[0], progress);
        await upload(photo.thumb, pair[1], progress);
        if (replace) {
          g.photos[g.photos.indexOf(replace)] = key;
          if (g.cover === replace) g.cover = key;
        } else {
          if (!g.photos.length) g.cover = key;
          g.photos.push(key);
        }
      }
      const filter = g.revision
        ? "?recipe_id=eq." + r.id + "&revision=eq." + g.revision
        : "";
      g.revision = crypto.randomUUID();
      const headers = await (await auth()).headers();
      sent = true;
      const response = await fetch(table + filter, {
        method: filter ? "PATCH" : "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify(g),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok || !(await response.json()).length) {
        sent = false;
        throw Error();
      }
      queue(pending, true);
      const removed = initial.photos
        .filter((k) => !g.photos.includes(k))
        .flatMap(paths);
      queue(removed);
      galleries = [...galleries.filter((x) => x.recipe_id !== r.id), g];
      remember();
      await cleanup(removed);
      lock(false);
      previews.forEach((p) => URL.revokeObjectURL(p));
      manage();
      get("message").textContent = "Spremembe so shranjene.";
    } catch {
      if (!sent) await cleanup(pending);
      lock(false);
      panel.close();
      await sync();
      modal(
        "Fotografije",
        `<p>${navigator.onLine ? "Sprememb ni bilo mogoče potrditi. Preveri fotografije in poskusi znova." : offline}</p>`,
      );
    }
  }
  async function prepare(list: FileList | null, replace?: string) {
    if (!list?.length || busy) return;
    if (!navigator.onLine) {
      message.textContent = offline;
      return;
    }
    if (
      list.length > 8 ||
      g.photos.length + list.length - (replace ? 1 : 0) > 40
    ) {
      message.textContent = "Izberi največ 8 slik naenkrat in do 40 na recept.";
      return;
    }
    lock(true);
    panel.scrollTop = 0;
    get("preview").replaceChildren();
    get("confirm").replaceChildren();
    message.textContent = "Pripravljam predogled …";
    try {
      const added: Prepared[] = [];
      const { optimize } = await import("./optimize");
      for (const f of list) {
        const photo = await optimize(f);
        added.push(photo);
        const img = new Image();
        img.src = URL.createObjectURL(photo.thumb);
        previews.push(img.src);
        get("preview").append(img);
      }
      message.textContent = replace
        ? "Želiš zamenjati izbrano fotografijo?"
        : "Predogled pred objavo";
      get("confirm").innerHTML =
        `<div class="actions"><button id="cancel">Prekliči</button><button class="primary" id="publish">${replace ? "Zamenjaj" : "Objavi"}</button></div>`;
      get("publish").onclick = () => save(added, replace);
      get("cancel").onclick = () => {
        previews.forEach((p) => URL.revokeObjectURL(p));
        manage();
      };
    } catch (e) {
      message.textContent =
        e instanceof Error && e.message
          ? e.message
          : "Fotografije ni mogoče pripraviti.";
    } finally {
      lock(false);
      files.value = capture.value = "";
    }
  }
  function pick(key?: string) {
    files.multiple = !key;
    files.onchange = () => prepare(files.files, key);
    files.click();
  }
  get("library").onclick = () => pick();
  get("camera").onclick = () => capture.click();
  capture.onchange = () => prepare(capture.files);
  get("hide").onclick = () => {
    g.hidden = !g.hidden;
    save();
  };
  if (get("restore"))
    get("restore").onclick = () => {
      g.hidden = false;
      g.cover = null;
      save();
    };
  panel.querySelectorAll(".row").forEach((row, i) => {
    const key = g.photos[i];
    function action(name: string, fn: () => void) {
      row.querySelector<HTMLButtonElement>("[data-" + name + "]")!.onclick = fn;
    }
    function move(to: number) {
      g.photos.splice(i, 1);
      g.photos.splice(to, 0, key);
      save();
    }
    action("up", () => move(i - 1));
    action("down", () => move(i + 1));
    action("cover", () => {
      g.cover = key;
      save();
    });
    action("replace", () => pick(key));
    action("delete", () => {
      if (!confirm("Želiš trajno odstraniti to fotografijo?")) return;
      g.photos.splice(i, 1);
      if (g.cover === key) g.cover = g.photos[0] ?? null;
      save();
    });
  });
}

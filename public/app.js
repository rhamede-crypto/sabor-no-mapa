import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./style.css";
import { origin, categories, prices } from "./domain.js";
import * as api from "./service.js";
const $ = (s) => document.querySelector(s);
const all = (s) => document.querySelectorAll(s);
const icon = (n) =>
  '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>';
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => "&#" + ch.charCodeAt(0) + ";");
const normalize = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const coords = (x) => x.location.coordinates.slice().reverse();
const km = (d) =>
  d < 1000
    ? Math.round(d) + " m"
    : (d / 1000).toFixed(1).replace(".", ",") + " km";
const foodIcons = [
  "cooking-pot",
  "sandwich",
  "pizza",
  "coffee",
  "fish",
  "salad",
  "ice-cream-bowl",
  "soup",
  "utensils",
];
const food = (c) => icon(foodIcons[categories.indexOf(c)] || "utensils");
all("[data-icon]").forEach((e) => (e.innerHTML = icon(e.dataset.icon)));
let tab = "all",
  center = { ...origin },
  radius = 2000,
  price = "",
  cat = "",
  rows = [],
  serial = 0,
  alertTimer,
  editor;
const saved = new Set(JSON.parse(localStorage.getItem("saved") || "[]"));
const dialog = $("#modal");
function toast(text) {
  clearTimeout(alertTimer);
  $("#toast").hidden = false;
  $("#toast").textContent = text;
  alertTimer = setTimeout(() => ($("#toast").hidden = true), 4300);
}
function modal(title, html) {
  editor?.remove();
  editor = null;
  dialog.innerHTML =
    '<div class="row modalHead"><h2>' +
    title +
    '</h2><button class="round" aria-label="Fechar" id="close">' +
    icon("x") +
    "</button></div>" +
    html +
    '<div role="alert" id="error"></div>';
  $("#close").onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function bind(fn) {
  const form = dialog.querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector("[type=submit]");
    button.disabled = true;
    $("#error").textContent = "";
    try {
      await fn(Object.fromEntries(new FormData(form)));
    } catch (err) {
      const messages = {
        "auth/invalid-credential": "Confira o e-mail e a senha.",
        "auth/email-already-in-use":
          "E-mail já cadastrado. Entre ou recupere a senha.",
        "auth/too-many-requests": "Muitas tentativas. Tente mais tarde.",
        "auth/weak-password": "Escolha uma senha mais forte.",
        "auth/network-request-failed": "Falha de conexão.",
      };
      const msg =
        messages[err.code] ||
        (err.name === "QuotaExceededError"
          ? "Espaço local insuficiente. Remova um cadastro."
          : err.code
            ? "Não foi possível concluir. Confira os dados e tente novamente."
            : err.message);
      if (dialog.open) $("#error").textContent = msg;
      else toast(msg);
    } finally {
      button.disabled = false;
    }
  };
}
function tile(m) {
  const layer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(m);
  layer.on("tileerror", () => {
    if (m === map) $("#tileError").hidden = false;
  });
  layer.on("tileload", () => {
    if (m === map) $("#tileError").hidden = true;
  });
}
function makeMap(id, point, z) {
  const m = L.map(id, { zoomControl: false, attributionControl: true }).setView(
    point,
    z,
  );
  L.control
    .zoom({
      position: "bottomright",
      zoomInTitle: "Aproximar",
      zoomOutTitle: "Afastar",
    })
    .addTo(m);
  tile(m);
  return m;
}
const map = makeMap("map", center, 15);
const group = L.layerGroup().addTo(map);
const dot = L.circleMarker(center, {
  radius: 8,
  color: "white",
  weight: 3,
  fillColor: "#2d64ee",
  fillOpacity: 1,
})
  .addTo(map)
  .bindTooltip("Centro da busca");
let markers = new Map();
const pic = (x) =>
  '<img loading="lazy" src="' + esc(x.photo) + '" alt="' + esc(x.name) + '">';
document.addEventListener(
  "error",
  (e) => {
    if (e.target.tagName === "IMG") e.target.hidden = true;
  },
  true,
);
function heart(x) {
  return (
    '<button aria-label="' +
    (saved.has(x._id) ? "Remover dos salvos" : "Salvar local") +
    '" class="heart round ' +
    (saved.has(x._id) ? "loved" : "") +
    '" data-save="' +
    esc(x._id) +
    '">' +
    icon("heart") +
    "</button>"
  );
}
function render() {
  const q = normalize($("#term").value.trim());
  const list = rows.filter(
    (x) =>
      (tab !== "saved" || saved.has(x._id)) &&
      (!price || x.price === price) &&
      (!cat || cat === x.category) &&
      normalize(
        [x.name, x.description, x.address, x.category].join(" "),
      ).includes(q),
  );
  list.sort((a, b) =>
    $("#order").value === "name"
      ? a.name.localeCompare(b.name, "pt-BR")
      : $("#order").value === "price"
        ? a.price.length - b.price.length || a.meters - b.meters
        : a.meters - b.meters,
  );
  $("#count").textContent =
    list.length +
    (list.length === 1 ? " local" : " locais") +
    (tab === "mine" ? " cadastrados" : " em até " + km(radius));
  $("#filter").classList.toggle("selected", !!price || radius !== 2000);
  $("#cards").innerHTML =
    list
      .map(
        (x, i) =>
          '<article><button class="card" data-id="' +
          i +
          '"><div class="photo">' +
          pic(x) +
          '<span class="dist">' +
          icon("navigation") +
          km(x.meters) +
          '</span></div><div class="info"><h3>' +
          esc(x.name) +
          "</h3><div>" +
          esc(x.category) +
          "<b>·</b>" +
          esc(x.price) +
          "</div><small>" +
          icon("map-pin") +
          esc(x.address) +
          "</small></div></button>" +
          heart(x) +
          "</article>",
      )
      .join("") ||
    '<div class="empty">' +
      icon(tab === "saved" ? "heart" : "store") +
      "<h2>" +
      (tab === "mine" && !rows.length
        ? "Cadastre seu primeiro local"
        : tab === "saved" && !saved.size
          ? "Seus favoritos vão aparecer aqui"
          : "Nenhum local nessa busca") +
      '</h2><button class="outline" id="clear">' +
      (tab === "mine" && !rows.length ? "Adicionar local" : "Explorar todos") +
      "</button></div>";
  if ($("#clear"))
    $("#clear").onclick =
      tab === "mine" && !rows.length ? () => edit() : () => switchTab("all");
  group.clearLayers();
  markers.clear();
  list.forEach((x, i) => {
    const marker = L.marker(coords(x), {
      icon: L.divIcon({
        className: "pin",
        iconSize: [38, 38],
        iconAnchor: [19, 34],
        html: "<div>" + food(x.category) + "</div>",
      }),
      title: x.name,
      alt: x.name,
    }).addTo(group);
    const label = document.createElement("span");
    label.textContent = x.name;
    marker
      .bindTooltip(label, { direction: "top", offset: [0, -34] })
      .on("click", () => detail(x));
    markers.set(x._id, marker);
    const card = $('[data-id="' + i + '"]');
    card.onclick = () => detail(x);
    card.onmouseenter = () => marker.openTooltip();
    card.onmouseleave = () => marker.closeTooltip();
  });
  all("[data-save]").forEach(
    (b) =>
      (b.onclick = () => {
        const id = b.dataset.save;
        if (saved.has(id)) saved.delete(id);
        else saved.add(id);
        localStorage.setItem("saved", JSON.stringify([...saved]));
        render();
      }),
  );
}
async function refresh(fit = true) {
  const ticket = ++serial;
  try {
    const response = await api.list(center, radius, tab === "mine");
    if (ticket !== serial) return;
    rows = response;
    render();
    dot.setLatLng(center);
    if (fit) {
      const points = rows.map(coords);
      if (tab !== "mine" || !points.length)
        points.push([center.lat, center.lng]);
      map.fitBounds(points, { padding: [52, 64], maxZoom: 16, animate: false });
    }
  } catch (err) {
    if (ticket === serial) {
      rows = [];
      render();
      $("#count").textContent = "Falha ao carregar";
      toast(err.message);
    }
  }
}
function chips() {
  $("#chips").innerHTML = ["", ...categories]
    .map(
      (c) =>
        '<button class="chip ' +
        (cat === c ? "selected" : "") +
        '" data-cat="' +
        c +
        '">' +
        (c ? food(c) + c : "Todas") +
        "</button>",
    )
    .join("");
  all("[data-cat]").forEach(
    (el) =>
      (el.onclick = () => {
        cat = el.dataset.cat;
        chips();
        render();
      }),
  );
}
function switchTab(n) {
  if (n === "mine" && !api.session()) return account();
  tab = n;
  cat = price = "";
  radius = 2000;
  $("#term").value = "";
  $("#catalog").scrollTop = 0;
  all("[data-tab]").forEach((el) =>
    el.classList.toggle("active", el.dataset.tab === n),
  );
  $("h1").innerHTML = {
    all: "Onde comer<span>?</span>",
    mine: "Meus locais",
    saved: "Locais salvos",
  }[n];
  chips();
  refresh();
}
function detail(x) {
  const [lat, lng] = coords(x);
  modal(
    esc(x.name),
    '<div class="hero">' +
      pic(x) +
      '</div><p class="accent">' +
      esc(x.category) +
      " · " +
      esc(x.price) +
      " · " +
      km(x.meters) +
      (x.example ? " · Exemplo fictício" : "") +
      "</p><p>" +
      esc(x.description) +
      "</p><p>" +
      icon("map-pin") +
      " " +
      esc(x.address) +
      '</p><div class="row actions"><button class="outline" id="focus">Ver no mapa</button><a class="primary" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=' +
      lat +
      "," +
      lng +
      '">Como chegar ' +
      icon("arrow-up-right") +
      "</a></div>" +
      (x.mine
        ? '<div class="row actions"><button id="edit">' +
          icon("pencil") +
          'Editar</button><button id="del">' +
          icon("trash-2") +
          "Excluir</button></div>"
        : ""),
  );
  $("#focus").onclick = () => {
    dialog.close();
    mobile(true);
    map.setView([lat, lng], 17, { animate: false });
    markers.get(x._id)?.openTooltip();
  };
  if (x.mine) {
    $("#edit").onclick = () => edit(x);
    $("#del").onclick = () => {
      modal(
        "Excluir local?",
        "<form><p>O cadastro de " +
          esc(x.name) +
          ' e sua foto serão removidos.</p><div class="row"><button type="button" id="cancel">Cancelar</button><button type="submit" class="primary">Confirmar exclusão</button></div></form>',
      );
      $("#cancel").onclick = () => detail(x);
      bind(async () => {
        await api.remove(x._id);
        saved.delete(x._id);
        localStorage.setItem("saved", JSON.stringify([...saved]));
        dialog.close();
        toast("Local excluído.");
        refresh();
      });
    };
  }
}
function options(items, value) {
  return items
    .map(
      (i) =>
        "<option " + (value === i ? "selected" : "") + ">" + i + "</option>",
    )
    .join("");
}
async function resize(file) {
  if (!file?.size) return undefined;
  if (
    file.size > 10000000 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("Envie um JPEG, PNG ou WebP de até 10 MB.");
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL("image/webp", 0.8);
}
function edit(x = {}) {
  if (!api.session()) return account();
  const pair = x.location ? coords(x) : [center.lat, center.lng];
  modal(
    x._id ? "Editar local" : "Adicionar local",
    '<form><label>Nome<input required minlength="2" maxlength="70" name="name" value="' +
      esc(x.name) +
      '" placeholder="Nome do restaurante"></label><div class="row"><label>Cozinha<select name="category">' +
      options(categories, x.category) +
      '</select></label><label>Preço<select name="price">' +
      options(prices, x.price) +
      '</select></label></div><label>Endereço<input required minlength="2" maxlength="130" name="address" value="' +
      esc(x.address) +
      '" placeholder="Rua, número e bairro"></label><label>Descrição<textarea maxlength="450" name="description" placeholder="O que vale a pena provar?">' +
      esc(x.description) +
      "</textarea></label><label>Foto " +
      (x._id ? "· deixe em branco para manter a atual" : "· até 10 MB") +
      '<input type="file" accept="image/jpeg,image/webp,image/png" name="photo" ' +
      (x._id ? "" : "required") +
      '></label><strong>Marque o ponto no mapa ou arraste o marcador</strong><div id="mini"></div><div class="row"><label>Latitude<input name="lat" type="number" step="any" min="-90" max="90" required></label><label>Longitude<input name="lng" type="number" step="any" min="-180" max="180" required></label></div><button type="submit" class="primary">Salvar local</button></form>',
  );
  editor = makeMap("mini", pair, 16);
  const marker = L.marker(pair, {
    draggable: true,
    icon: L.divIcon({
      className: "pin",
      iconAnchor: [19, 34],
      iconSize: [38, 38],
      html: "<div>" + icon("map-pin") + "</div>",
    }),
  }).addTo(editor);
  const fields = ["lat", "lng"].map((k) => $("[name=" + k + "]"));
  function point(ll) {
    marker.setLatLng(ll);
    fields[0].value = ll.lat.toFixed(6);
    fields[1].value = ll.lng.toFixed(6);
  }
  point(marker.getLatLng());
  editor.on("click", (e) => point(e.latlng.wrap()));
  marker.on("dragend", () => point(marker.getLatLng().wrap()));
  fields.forEach(
    (f) =>
      (f.onchange = () => {
        if (fields.every((i) => i.checkValidity())) {
          const ll = fields.map((i) => Number(i.value));
          marker.setLatLng(ll);
          editor.panTo(ll);
        }
      }),
  );
  bind(async (data) => {
    const { photo, ...fields } = data;
    await api.save(
      {
        ...fields,
        lat: Number(fields.lat),
        lng: Number(fields.lng),
        image: await resize(photo),
      },
      x._id,
    );
    dialog.close();
    mobile(false);
    switchTab("mine");
    toast("Local salvo.");
  });
}
function account(mode = "login") {
  if (api.session()) {
    modal(
      "Minha conta",
      api.config.demo
        ? "<p>Demonstração local. Os cadastros ficam neste navegador. Para usar autenticação por e-mail, abra a versão conectada.</p>"
        : "<p>" +
            esc(api.session()) +
            '</p><button class="outline" id="logout">Sair da conta</button>',
    );
    if ($("#logout"))
      $("#logout").onclick = async () => {
        await api.account("logout");
        dialog.close();
        switchTab("all");
        userIcon();
      };
    return;
  }
  const title = {
    login: "Entrar",
    signup: "Criar conta",
    reset: "Recuperar senha",
  }[mode];
  modal(
    title,
    '<form><label>E-mail<input type="email" name="email" autocomplete="email" required></label>' +
      (mode === "reset"
        ? ""
        : '<label>Senha<input name="password" type="password" autocomplete="' +
          (mode === "login" ? "current-password" : "new-password") +
          '" required minlength="6"></label>') +
      '<button type="submit" class="primary">' +
      (mode === "reset" ? "Enviar link" : title) +
      '</button></form><div class="row actions">' +
      (mode === "login"
        ? '<button id="signup">Criar conta</button><button id="reset">Esqueci a senha</button>'
        : '<button id="login">Voltar para entrar</button>') +
      "</div>",
  );
  all(".actions button").forEach((b) => (b.onclick = () => account(b.id)));
  bind(async (d) => {
    const result = await api.account(mode, d.email, d.password);
    dialog.close();
    userIcon();
    refresh();
    toast(
      result === "verify"
        ? "Confirme o e-mail pelo link enviado e entre novamente."
        : mode === "reset"
          ? "Se houver uma conta, você receberá um link por e-mail."
          : "Você entrou na sua conta.",
    );
  });
}
function userIcon() {
  const name = api.session();
  $("#user").innerHTML = name ? esc(name[0].toUpperCase()) : icon("user");
  $("#user").title = name || "Entrar";
}
function mobile(on) {
  document.body.classList.toggle("mapMode", on);
  $("#toggle").innerHTML = on ? icon("list") + "Lista" : icon("map") + "Mapa";
  map.invalidateSize();
}
function relocate(lat, lng, name) {
  center = { lat, lng };
  $("#center span").textContent = name;
  if (tab === "mine") switchTab("all");
  else refresh();
}
function locate() {
  if (!navigator.geolocation) return toast("Localização indisponível.");
  navigator.geolocation.getCurrentPosition(
    (p) => relocate(p.coords.latitude, p.coords.longitude, "Minha localização"),
    () => toast("Sem acesso à localização. Escolha um ponto no mapa."),
    { timeout: 10000 },
  );
}
$("#gps").onclick = locate;
$("#center").onclick = () => {
  modal(
    "Centro da busca",
    '<div class="choices"><button id="city">' +
      icon("map-pin") +
      'Cajazeiras, PB</button><button id="here">' +
      icon("locate-fixed") +
      'Usar minha localização</button><button id="custom">' +
      icon("map") +
      "Usar o centro do mapa</button></div>",
  );
  $("#city").onclick = () => {
    dialog.close();
    relocate(origin.lat, origin.lng, "Cajazeiras, PB");
  };
  $("#here").onclick = () => {
    dialog.close();
    locate();
  };
  $("#custom").onclick = () => {
    dialog.close();
    $("#area").click();
  };
};
$("#area").onclick = () => {
  const c = map.getCenter().wrap();
  relocate(c.lat, c.lng, "Área do mapa");
};
$("#toggle").onclick = () =>
  mobile(!document.body.classList.contains("mapMode"));
$("#filter").onclick = () => {
  modal(
    "Filtros",
    '<form><label>Faixa de preço<select name="price"><option value="">Todos os preços</option>' +
      options(prices, price) +
      "</select></label>" +
      (tab === "mine"
        ? ""
        : '<label>Distância máxima<select name="radius">' +
          [500, 1000, 2000, 5000, 10000, 50000]
            .map(
              (v) =>
                '<option value="' +
                v +
                '" ' +
                (radius === v ? "selected" : "") +
                ">" +
                km(v) +
                "</option>",
            )
            .join("") +
          "</select></label>") +
      '<button class="primary" type="submit">Aplicar filtros</button></form>',
  );
  bind((d) => {
    price = d.price;
    radius = Number(d.radius || 2000);
    dialog.close();
    refresh();
  });
};
$("#term").oninput = render;
$("#order").onchange = render;
$("#add").onclick = () => edit();
$("#user").onclick = () => account();
all("[data-tab]").forEach(
  (el) =>
    (el.onclick = () => {
      mobile(false);
      switchTab(el.dataset.tab);
    }),
);
if (api.config.demo)
  $("#note").textContent += " Demonstração local neste navegador.";
mobile(false);
userIcon();
chips();
refresh();

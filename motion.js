/* =========================================================
   motion.js — サイト全体の「動き」をまとめたファイル
   ---------------------------------------------------------
   ・main.js（中身・機能）のあとに読み込みます。main.js は変えていません。
   ・ライブラリは使っていません（素のJavaScriptだけ）。
   ・このファイルと motion.css を外せば、動きを足す前の状態に戻ります。
   ・各ブロックの先頭に「何をしているか」を書いています。
     数字（強さ・速さ）は CONFIG にまとめてあるので、そこを変えれば調整できます。
   ========================================================= */
(() => {
    "use strict";

    const CONFIG = {
        heroRadius: 170,      // トップの文字がカーソルに反応する範囲(px)
        heroPush: 16,         // トップの文字が逃げる最大距離(px)
        headRadius: 140,      // 英字見出しが反応する範囲(px)
        magnetPull: 0.28,     // ボタンが引き寄せられる強さ(0〜1)
        magnetMax: 10,        // ボタンが動く最大距離(px)
        countDuration: 1600,  // 数字のカウントアップ時間(ms)
    };

    const html = document.documentElement;
    const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;

    // 動きを減らす設定の人には、何も足さない（CSS側も .motion が無いと元のまま）
    if (REDUCED) return;
    html.classList.add("motion");
    if (FINE) html.classList.add("has-pointer");

    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const EASE = "cubic-bezier(.22, .61, .36, 1)";

    /* ---------------------------------------------------------
       共通：1つの requestAnimationFrame で、動いているものだけ更新する
       （何も動いていないときはループを止めて、無駄な処理をしない）
       --------------------------------------------------------- */
    const tasks = new Set();
    let ticking = false;
    function loop() {
        tasks.forEach(fn => { if (!fn()) tasks.delete(fn); });
        if (tasks.size) requestAnimationFrame(loop); else ticking = false;
    }
    function run(fn) {
        tasks.add(fn);
        if (!ticking) { ticking = true; requestAnimationFrame(loop); }
    }

    // マウスの位置（画面座標）
    const mouse = { x: -9999, y: -9999 };
    if (FINE) {
        window.addEventListener("pointermove", e => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
        document.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
    }

    // 文字を1文字ずつ <span> に分ける（読み上げ用に元の文字は aria-label に残す）
    function splitChars(el, cls) {
        const label = el.textContent.replace(/\s+/g, " ").trim();
        const out = [];
        const walk = node => {
            [...node.childNodes].forEach(n => {
                if (n.nodeType === 3) {
                    const frag = document.createDocumentFragment();
                    [...n.textContent].forEach(c => {
                        if (c === " " || c === "\n") { frag.appendChild(document.createTextNode(c === "\n" ? "" : " ")); return; }
                        const s = document.createElement("span");
                        s.className = cls;
                        s.setAttribute("aria-hidden", "true");
                        s.innerHTML = '<span class="' + cls + '__in">' + c + "</span>";
                        frag.appendChild(s);
                        out.push(s);
                    });
                    n.replaceWith(frag);
                } else if (n.nodeType === 1) walk(n);
            });
        };
        walk(el);
        el.setAttribute("aria-label", label);
        return out;
    }

    /* ---------------------------------------------------------
       1. トップ（HERO）
          ・「KEIO CAMERA CLUB」が1文字ずつ下から現れる
          ・カーソルが近づくと、文字がすっと逃げて少し大きくなる
          ・背景写真はスクロールに合わせてゆっくり動く（パララックス）
          ・撮影者名は切り替わるたびに下からふわっと入れ替わる
       --------------------------------------------------------- */
    const heroEn = document.querySelector(".hero__en");
    if (heroEn) {
        const chars = splitChars(heroEn, "ch");
        chars.forEach((c, i) => c.style.setProperty("--d", (0.25 + i * 0.045) + "s"));
        requestAnimationFrame(() => heroEn.classList.add("is-in"));
        const introEnd = (0.25 + chars.length * 0.045 + 1.1) * 1000;
        setTimeout(() => heroEn.classList.add("is-done"), introEnd);

        if (FINE) {
            const st = chars.map(() => ({ x: 0, y: 0, s: 1, r: 0 }));
            const hero = document.querySelector(".hero");
            let heroActive = false;
            const update = () => {
                let moving = false;
                chars.forEach((c, i) => {
                    const r = c.getBoundingClientRect();
                    const t = st[i];
                    // 動かす前の位置で距離を測る（動いた分を引く）
                    const dx = r.left + r.width / 2 - t.x - mouse.x;
                    const dy = r.top + r.height / 2 - t.y - mouse.y;
                    const d = Math.hypot(dx, dy) || 1;
                    const f = heroActive ? Math.pow(clamp(1 - d / CONFIG.heroRadius, 0, 1), 2) : 0;
                    const tx = dx / d * CONFIG.heroPush * f, ty = dy / d * CONFIG.heroPush * f;
                    t.x = lerp(t.x, tx, 0.12); t.y = lerp(t.y, ty, 0.12);
                    t.s = lerp(t.s, 1 + 0.16 * f, 0.12); t.r = lerp(t.r, (-dx / CONFIG.heroRadius) * 8 * f, 0.12);
                    c.style.transform = `translate3d(${t.x.toFixed(2)}px,${t.y.toFixed(2)}px,0) rotate(${t.r.toFixed(2)}deg) scale(${t.s.toFixed(3)})`;
                    if (Math.abs(t.x - tx) > 0.05 || Math.abs(t.y - ty) > 0.05 || Math.abs(t.s - 1 - 0.16 * f) > 0.001) moving = true;
                });
                return heroActive || moving;
            };
            hero.addEventListener("pointerenter", () => { heroActive = true; run(update); });
            hero.addEventListener("pointerleave", () => { heroActive = false; });
        }
    }

    // 撮影者名：中身が変わったら、下から入れ替わるアニメーションをかけ直す
    const heroCredit = document.getElementById("heroCredit");
    if (heroCredit) {
        new MutationObserver(() => {
            heroCredit.classList.remove("is-swap");
            void heroCredit.offsetWidth;
            heroCredit.classList.add("is-swap");
        }).observe(heroCredit, { childList: true, characterData: true, subtree: true });
    }

    /* ---------------------------------------------------------
       2. 英字の見出し（NEWS / ABOUT US など）
          カーソルが近づくと、近い文字ほど浮き上がり・傾き・字間が広がる
       --------------------------------------------------------- */
    // 見出しごとの強さ：radius=反応する範囲(px) / lift=浮く量 / spread=横に広がる量 / tilt=傾き(度) / grow=大きくなる割合
    const KINETIC = [
        { sel: "main .heading__en, .faq h3", radius: CONFIG.headRadius, lift: 7, spread: 5, tilt: 10, grow: 0.18 },
        { sel: "main .heading__ja",          radius: 160, lift: 8, spread: 4, tilt: 7, grow: 0.12 },
        { sel: ".hero__lead",                radius: 130, lift: 6, spread: 3, tilt: 8, grow: 0.15 },
        { sel: ".header .logo__text small, .header .logo__text strong", radius: 90, lift: 4, spread: 2, tilt: 8, grow: 0.15 },
        { sel: ".header .nav a",             radius: 80, lift: 4, spread: 2, tilt: 6, grow: 0.12 },
    ];
    function kinetic(h, o) {
        const wrap = document.createElement("span");
        wrap.className = "kt";
        while (h.firstChild) wrap.appendChild(h.firstChild);
        h.appendChild(wrap);
        const chars = splitChars(wrap, "kc");
        // リンクの中は読み上げが二重にならないよう、aria-label は付けない
        if (h.closest("a")) wrap.removeAttribute("aria-label");
        const st = chars.map(() => ({ x: 0, y: 0, r: 0, s: 1 }));
        const R = o.radius;
        const inRange = () => {
            const hr = h.getBoundingClientRect();
            return mouse.y > hr.top - R && mouse.y < hr.bottom + R && mouse.x > hr.left - R && mouse.x < hr.right + R;
        };
        const update = () => {
            const near = inRange();
            let moving = false;
            chars.forEach((c, i) => {
                const r = c.getBoundingClientRect();
                const t = st[i];
                const dx = mouse.x - (r.left + r.width / 2 - t.x);
                const dy = mouse.y - (r.top + r.height / 2 - t.y);
                const f = near ? Math.pow(clamp(1 - Math.hypot(dx, dy) / R, 0, 1), 1.6) : 0;
                const tx = -Math.sign(dx) * o.spread * f, ty = -o.lift * f, tr = (dx / R) * -o.tilt * f, ts = 1 + o.grow * f;
                t.x = lerp(t.x, tx, 0.14); t.y = lerp(t.y, ty, 0.14); t.r = lerp(t.r, tr, 0.14); t.s = lerp(t.s, ts, 0.14);
                c.style.transform = `translate3d(${t.x.toFixed(2)}px,${t.y.toFixed(2)}px,0) rotate(${t.r.toFixed(2)}deg) scale(${t.s.toFixed(3)})`;
                if (Math.abs(t.y - ty) > 0.05 || Math.abs(t.x - tx) > 0.05) moving = true;
            });
            return near || moving;
        };
        window.addEventListener("pointermove", () => { if (inRange()) run(update); }, { passive: true });
    }
    if (FINE) KINETIC.forEach(o => document.querySelectorAll(o.sel).forEach(h => kinetic(h, o)));

    /* ---------------------------------------------------------
       3. カスタムカーソル（パソコンのみ）
          ・ふだん：カメラのフォーカス枠
          ・リンクやボタンの上：円が広がる
          ・写真の上：「VIEW」  ・ドラッグできる写真の上：「DRAG」
          ・入力欄の上：消えて、ふつうのカーソルだけになる
          ふつうのカーソルはそのまま残しているので、操作は今までどおりです。
       --------------------------------------------------------- */
    if (FINE) {
        const cur = document.createElement("div");
        cur.className = "cursor";
        cur.setAttribute("aria-hidden", "true");
        cur.innerHTML = '<i class="cursor__c"></i><i class="cursor__c"></i><i class="cursor__c"></i><i class="cursor__c"></i><span class="cursor__label"></span>';
        document.body.appendChild(cur);
        const label = cur.querySelector(".cursor__label");
        const pos = { x: -100, y: -100 };
        let shown = false;
        const follow = () => {
            pos.x = lerp(pos.x, mouse.x, 0.22);
            pos.y = lerp(pos.y, mouse.y, 0.22);
            cur.style.transform = `translate3d(${pos.x}px,${pos.y}px,0)`;
            return shown || Math.abs(pos.x - mouse.x) > 0.3;
        };
        window.addEventListener("pointermove", e => {
            if (e.pointerType !== "mouse") return;
            if (!shown) { shown = true; pos.x = mouse.x; pos.y = mouse.y; cur.classList.add("is-on"); }
            run(follow);
        }, { passive: true });
        document.addEventListener("pointerleave", () => { shown = false; cur.classList.remove("is-on"); });
        document.addEventListener("pointerover", e => {
            const t = e.target;
            let state = "";
            if (t.closest("input, textarea, select, [contenteditable]")) state = "off";
            else if (t.closest('[data-cursor="drag"]')) state = "drag";
            else if (t.closest(".gallery figure, .works figure, .report .ph, .card .ph")) state = "view";
            else if (t.closest("a, button, summary, label, .report")) state = "link";
            cur.dataset.state = state;
            label.textContent = state === "view" ? "VIEW" : state === "drag" ? "DRAG" : "";
        });
        document.addEventListener("pointerdown", () => cur.classList.add("is-down"));
        document.addEventListener("pointerup", () => cur.classList.remove("is-down"));
    }

    /* ---------------------------------------------------------
       4. マグネットボタン（パソコンのみ）
          ボタンにカーソルを近づけると、少しだけ引き寄せられる
       --------------------------------------------------------- */
    if (FINE) {
        document.querySelectorAll(".btn, .to-top, .reports__filter button").forEach(el => {
            const st = { x: 0, y: 0, tx: 0, ty: 0, on: false };
            const update = () => {
                st.x = lerp(st.x, st.tx, 0.18); st.y = lerp(st.y, st.ty, 0.18);
                el.style.translate = `${st.x.toFixed(2)}px ${st.y.toFixed(2)}px`;
                const moving = Math.abs(st.x - st.tx) > 0.05 || Math.abs(st.y - st.ty) > 0.05;
                if (!st.on && !moving) el.style.translate = "";
                return st.on || moving;
            };
            el.addEventListener("pointermove", e => {
                const r = el.getBoundingClientRect();
                st.tx = clamp((e.clientX - (r.left + r.width / 2)) * CONFIG.magnetPull, -CONFIG.magnetMax, CONFIG.magnetMax);
                st.ty = clamp((e.clientY - (r.top + r.height / 2)) * CONFIG.magnetPull, -CONFIG.magnetMax, CONFIG.magnetMax);
                st.on = true; run(update);
            });
            el.addEventListener("pointerleave", () => { st.tx = st.ty = 0; st.on = false; run(update); });
        });
    }

    /* ---------------------------------------------------------
       5. スクロールで現れる動き（中身に合わせて動きを変える）
          main.js が .reveal に .is-visible を付けるので、
          ここでは「どう現れるか」の種類（data-rv）を付けるだけ。
          写真：下から幕が上がるように出る ／ 一覧：上から順番に出る
       --------------------------------------------------------- */
    const setRv = (sel, type) => document.querySelectorAll(sel).forEach(el => el.dataset.rv = type);
    setRv(".about__photos", "photos");
    setRv(".news__list, .about__text, .join > .reveal, .faq, .request__types, .flow, .gallery", "stagger");
    setRv(".schedule", "schedule");
    setRv(".card, #reportsList .report", "card");
    // 順番に出すものは、子どもに番号（--i）を振る
    document.querySelectorAll('[data-rv="stagger"], [data-rv="schedule"]').forEach(box => {
        const kids = box.matches(".about__text, .join > .reveal")
            ? box.querySelectorAll(":scope > :not(.stats):not(.join__info), .stats > div, .join__info > div")
            : box.querySelectorAll(":scope > li, :scope > details, :scope > div, :scope > figure, :scope > h3");
        kids.forEach((k, i) => {
            k.classList.add("rv-i");
            k.style.setProperty("--i", box.matches(".gallery") ? [0, 3, 1, 5, 2, 6, 4, 7][i % 8] : i);
        });
    });

    /* ---------------------------------------------------------
       6. 数字のカウントアップ（146名・6キャンパス・100周年）
       --------------------------------------------------------- */
    const stats = document.querySelector(".stats");
    if (stats) {
        const nums = [...stats.querySelectorAll("dd")].map(dd => {
            const node = [...dd.childNodes].find(n => n.nodeType === 3 && /\d/.test(n.textContent));
            if (!node) return null;
            const end = parseInt(node.textContent, 10);
            const span = document.createElement("span");
            span.className = "count";
            span.style.minWidth = String(end).length + "ch";
            span.textContent = "0";
            node.replaceWith(span);
            return { span, end };
        }).filter(Boolean);
        const io = new IntersectionObserver(es => {
            if (!es[0].isIntersecting) return;
            io.disconnect();
            const t0 = performance.now();
            run(() => {
                const p = clamp((performance.now() - t0) / CONFIG.countDuration, 0, 1);
                const e = 1 - Math.pow(1 - p, 3);
                nums.forEach(n => n.span.textContent = Math.round(n.end * e));
                return p < 1;
            });
        }, { threshold: 0.6 });
        io.observe(stats);
    }

    /* ---------------------------------------------------------
       7. パララックス（スクロールに合わせて写真がゆっくり動く）
          data-speed の値が大きいほど大きく動く（マイナスは逆向き）
       --------------------------------------------------------- */
    const para = [];
    const addPara = (el, speed, mode) => el && para.push({ el, speed, mode });
    addPara(document.getElementById("slides"), 0.28, "hero");
    const ap = document.querySelectorAll(".about__photos .ph");
    addPara(ap[0], -0.07, "y");
    addPara(ap[1], 0.07, "y");
    if (FINE) {
        document.querySelectorAll(".gallery figure .ph").forEach((ph, i) => addPara(ph, i % 2 ? 0.05 : -0.05, "inner"));
    }
    let featureImg = null;
    const refreshFeature = () => {
        const f = document.querySelector("#reportsList .report--feature .ph");
        featureImg = f;
    };
    refreshFeature();
    const vh = () => window.innerHeight;
    function parallax() {
        const h = vh();
        para.forEach(p => {
            const r = p.el.getBoundingClientRect();
            if (r.bottom < -100 || r.top > h + 100) return;
            if (p.mode === "hero") {
                p.el.style.transform = `translate3d(0,${(window.scrollY * p.speed).toFixed(1)}px,0)`;
            } else {
                const off = (r.top + r.height / 2 - h / 2) * p.speed;
                if (p.mode === "inner") p.el.style.setProperty("--py", off.toFixed(1) + "px");
                else p.el.style.translate = `0 ${off.toFixed(1)}px`;
            }
        });
        if (featureImg) {
            const r = featureImg.getBoundingClientRect();
            if (r.bottom > 0 && r.top < h) featureImg.style.setProperty("--py", ((r.top + r.height / 2 - h / 2) * -0.06).toFixed(1) + "px");
        }
        return false;
    }
    window.addEventListener("scroll", () => run(parallax), { passive: true });
    window.addEventListener("resize", () => run(parallax));
    run(parallax);

    /* ---------------------------------------------------------
       9. 活動報告：カテゴリーを切り替えたとき、記事がなめらかに並び替わる
          （切り替え前の位置を覚えておき、新しい位置まで動かす）
       --------------------------------------------------------- */
    function flipFilter(filterEl, listEl) {
        if (!filterEl || !listEl) return;
        let before = new Map();
        filterEl.addEventListener("click", e => {
            if (!e.target.closest("button")) return;
            before = new Map();
            listEl.querySelectorAll(".report").forEach(r => {
                if (r.offsetParent) before.set(r, r.getBoundingClientRect());
            });
            requestAnimationFrame(() => {
                listEl.querySelectorAll(".report").forEach(r => {
                    if (!r.offsetParent) return;
                    const now = r.getBoundingClientRect();
                    const old = before.get(r);
                    if (old && Math.abs(old.width - now.width) < 2) {
                        const dx = old.left - now.left, dy = old.top - now.top;
                        if (Math.abs(dx) + Math.abs(dy) > 1) r.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 650, easing: EASE });
                    } else {
                        r.animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 600, easing: EASE });
                    }
                });
            });
        }, true);
    }
    flipFilter(document.getElementById("reportFilter"), document.getElementById("reportsList"));
    document.getElementById("archiveOpen")?.addEventListener("click", () =>
        requestAnimationFrame(() => {
            const af = document.getElementById("archiveFilter");
            if (!af.dataset.flip) { af.dataset.flip = "1"; flipFilter(af, document.getElementById("archiveList")); }
        }));

    /* ---------------------------------------------------------
       10. 写真をクリックしたとき、その場所から拡大して開く
           （ギャラリーと「すべての作品」）
       --------------------------------------------------------- */
    const lbImg = document.getElementById("lbImg");
    function zoomFrom(srcEl) {
        const from = srcEl.getBoundingClientRect();
        const img = lbImg.querySelector("img, .ph");
        if (!img) return;
        const go = () => {
            const to = img.getBoundingClientRect();
            if (!to.width) return;
            const s = from.width / to.width;
            const dx = from.left + from.width / 2 - (to.left + to.width / 2);
            const dy = from.top + from.height / 2 - (to.top + to.height / 2);
            img.animate([
                { transform: `translate(${dx}px,${dy}px) scale(${s})`, clipPath: "inset(0)" },
                { transform: "none", clipPath: "inset(0)" }
            ], { duration: 700, easing: EASE });
        };
        if (img.tagName !== "IMG" || img.complete) requestAnimationFrame(go);
        else img.addEventListener("load", go, { once: true });
    }
    document.querySelectorAll("#galleryGrid figure").forEach(f => f.addEventListener("click", () => zoomFrom(f.querySelector(".ph"))));
    document.getElementById("worksList")?.addEventListener("click", e => {
        const f = e.target.closest("figure");
        if (f) zoomFrom(f.querySelector("img"));
    });

    /* ---------------------------------------------------------
       11. 記事の写真（2枚以上あるとき）を、マウスでドラッグしても切り替えられる
       --------------------------------------------------------- */
    const modalBody = document.getElementById("modalBody");
    if (modalBody) {
        let sx = null;
        new MutationObserver(() => {
            const ph = modalBody.querySelector(".ph");
            if (ph) ph.dataset.cursor = ph.querySelector(".m-arrow") ? "drag" : "";
        }).observe(modalBody, { childList: true, subtree: true });
        modalBody.addEventListener("pointerdown", e => {
            if (e.pointerType !== "mouse" || e.target.closest("button") || !e.target.closest('.ph[data-cursor="drag"]')) return;
            sx = e.clientX;
            e.preventDefault();
        });
        window.addEventListener("pointerup", e => {
            if (sx === null) return;
            const dx = e.clientX - sx; sx = null;
            if (Math.abs(dx) < 50) return;
            modalBody.querySelector(dx < 0 ? ".m-arrow--next" : ".m-arrow--prev")?.click();
        });
    }

    /* ---------------------------------------------------------
       12. Q&A：なめらかに開いたり閉じたりする（＋が回る）
       --------------------------------------------------------- */
    document.querySelectorAll(".faq details").forEach(d => {
        const sum = d.querySelector("summary");
        const body = d.querySelector("p");
        let anim = null;
        sum.addEventListener("click", e => {
            e.preventDefault();
            if (anim) anim.cancel();
            if (!d.open) {
                d.open = true;
                const h = body.offsetHeight;
                anim = body.animate([{ height: "0px", opacity: 0 }, { height: h + "px", opacity: 1 }], { duration: 450, easing: EASE });
                anim.onfinish = () => anim = null;
            } else {
                d.classList.add("is-closing");
                const h = body.offsetHeight;
                anim = body.animate([{ height: h + "px", opacity: 1 }, { height: "0px", opacity: 0 }], { duration: 350, easing: EASE });
                anim.onfinish = () => { d.open = false; d.classList.remove("is-closing"); anim = null; };
            }
        });
    });

})();

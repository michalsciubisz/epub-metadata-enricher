"use strict";

Studio.createUi = function () {
    const byId = (id) => document.getElementById(id);

    const languageSelect = byId("language");
    const translate = (pl, en) => languageSelect.value === "en" ? en : pl;
    const localized = [];
    let toastTimer;

    function notify(message, duration = 4500) {
        const toast = byId("toast");
        toast.textContent = message;
        toast.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast.classList.remove("show");
            toast.textContent = "";
        }, duration);
    }

    async function copyText(value) {
        try {
            await navigator.clipboard.writeText(value);
            notify(translate("Skopiowano tekst.", "Text copied."));
        } catch {
            notify(translate("Nie udało się skopiować tekstu.", "Could not copy the text."));
        }
    }

    function titleWithAuthors({title, authors}) {
        return [title, authors].filter(Boolean).join(" ");
    }

    async function copyField(input, label, button) {
        if (!input.value) {
            notify(translate("Brak wartości w polu „" + label + "”.", "No value in “" + label + "”."));
            return;
        }
        try {
            await navigator.clipboard.writeText(input.value);
            button.classList.add("copied");
            notify(translate("Skopiowano pole „" + label + "”.", "Copied “" + label + "”."));
            setTimeout(() => button.classList.remove("copied"), 1200);
        } catch {
            input.focus();
            input.select();
            notify(translate("Tekst zaznaczony. Skopiuj go przez Ctrl+C.", "Text selected. Press Ctrl+C to copy it."));
        }
    }

    function node(tag, value, className) {
        const element = document.createElement(tag);
        if (value !== undefined) element.textContent = value;
        if (className) element.className = className;
        return element;
    }

    function reportButton(pl, en, action) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "textbtn";
        button.textContent = translate(pl, en);
        button.addEventListener("click", () => action(button));
        return button;
    }

    for (const node of document.querySelectorAll("[data-en]")) {
        const polish = node.textContent;
        localized.push(() => { node.textContent = translate(polish, node.dataset.en); });
    }
    for (const node of document.querySelectorAll("[data-placeholder-en]")) {
        const polish = node.placeholder;
        localized.push(() => { node.placeholder = translate(polish, node.dataset.placeholderEn); });
    }

    function updateLanguage() {
        document.documentElement.lang = languageSelect.value;
        document.title = translate("Metadane do Calibre", "Metadata for Calibre");
        localized.forEach((update) => update());
    }

    return {
        byId, languageSelect, translate, localized, notify, copyText, titleWithAuthors, copyField, node, reportButton, updateLanguage
    };
};

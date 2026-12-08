"use strict";

const form = document.getElementById("form");
const error = document.getElementById("error");
const quit = document.getElementById("quit");
const saveButton = document.getElementById("save");
const api = window.salesAssistSetup;

const fields = {
  deepgramKey: document.getElementById("deepgramKey"),
  deepseekKey: document.getElementById("deepseekKey"),
  anthropicKey: document.getElementById("anthropicKey"),
};

function setError(message) {
  error.textContent = message || "";
}

if (!api) {
  setError("The desktop bridge did not load. Reinstall the app.");
} else {
  api
    .getConfig()
    .then((config) => {
      if (!config) return;
      for (const [name, input] of Object.entries(fields)) {
        if (config[name]) input.value = config[name];
      }
      const first = config.deepgramKey ? fields.deepseekKey : fields.deepgramKey;
      first.focus();
    })
    .catch(() => {
      setError("Could not read the saved settings.");
    });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!api) return;

  setError("");
  saveButton.disabled = true;
  saveButton.textContent = "Starting...";

  try {
    const saved = await api.save({
      deepgramKey: fields.deepgramKey.value,
      deepseekKey: fields.deepseekKey.value,
      anthropicKey: fields.anthropicKey.value,
    });

    if (!saved.ok) {
      setError(saved.error);
      return;
    }

    const done = await api.done();
    if (!done.ok) {
      setError(done.error);
      return;
    }

    // The main process takes over from here and focuses the app window.
  } catch {
    setError("Could not save the settings. Restart the app and try again.");
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save and start";
  }
});

quit.addEventListener("click", () => {
  if (api) api.quit();
});

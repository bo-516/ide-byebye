import { DEVIN_DESKTOP_ERRORS } from '../../shared/constants.js';

/**
 * CommonJS extension source that places a draft in the Devin Desktop IDE composer.
 *
 * Boundary: the caller supplies the current Devin command as `COMMANDS[0]`. Wait for the IDE
 * sidebar composer to take focus before issuing the one insertion. The retired Cascade action
 * names can return without delivering anything and must not be retried as a fallback.
 *
 * @type {string} Source embedded in the generated workspace bridge extension.
 */
export const DEVIN_IDE_PLACEMENT_SOURCE = `/** Maximum time for Devin's sidebar and chat client to become ready. */
const COMPOSER_TIMEOUT_MS = 10000;
/** Delay between focus probes while the Devin sidebar mounts. */
const COMPOSER_POLL_MS = 100;
/** Idempotent focus action accepted by the current Devin chat router. */
const FOCUS_COMPOSER_ARGUMENT = JSON.stringify({ actionType: "openChatPanel", payload: [] });

/**
 * Open and focus the main composer. View visibility alone can precede chat-client registration.
 * @param {string} command Current Devin workbench action command.
 * @returns {Promise<void>} Resolves once the main panel reports focus, or rejects on timeout.
 */
async function focusComposer(command) {
  const cascade = vscode.Cascade;
  if (!cascade || typeof cascade.openPanel !== "function" || typeof cascade.getFocusState !== "function")
    throw new Error(${JSON.stringify(DEVIN_DESKTOP_ERRORS.panel)});
  const deadline = Date.now() + COMPOSER_TIMEOUT_MS;
  const timeoutError = new Error(${JSON.stringify(DEVIN_DESKTOP_ERRORS.focus)});
  const waitForFocus = async () => {
    await cascade.openPanel();
    while (Date.now() < deadline) {
      const state = await cascade.getFocusState();
      if (state?.isVisible && Date.now() < deadline) {
        await vscode.commands.executeCommand(command, FOCUS_COMPOSER_ARGUMENT);
        if ((await cascade.getFocusState())?.isFocused && Date.now() < deadline)
          return;
      }
      await new Promise((resolve) => setTimeout(resolve, COMPOSER_POLL_MS));
    }
    throw timeoutError;
  };
  let timer;
  try {
    await Promise.race([
      waitForFocus(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(timeoutError), COMPOSER_TIMEOUT_MS); }),
    ]);
  }
  finally {
    clearTimeout(timer);
  }
}

/**
 * Deliver one supported draft action once the matching IDE window has a focused composer.
 * @param {{ argument: string }} request Bridge request with the encoded Devin text block.
 * @returns {Promise<void>} Resolves after the current workbench command completes.
 */
async function place(request) {
  const command = COMMANDS[0];
  if (!(await vscode.commands.getCommands()).includes(command))
    throw new Error(${JSON.stringify(DEVIN_DESKTOP_ERRORS.command)});
  await focusComposer(command);
  await vscode.commands.executeCommand(command, request.argument);
}`;

/**
 * CommonJS placement for standalone Windsurf, where either legacy workbench command may be registered.
 *
 * @type {string} Source embedded in the pre-merge Windsurf bridge extension.
 */
export const WINDSURF_PLACEMENT_SOURCE = `/**
 * Try opening the legacy panel when the Cascade extension API is available.
 * @returns {Promise<void>} Resolves even when this host cannot reveal its panel directly.
 */
async function ensureChatPanel() {
  try {
    const cascade = vscode.Cascade;
    if (!cascade || typeof cascade.openPanel !== "function")
      return;
    if (typeof cascade.getFocusState === "function") {
      const state = await cascade.getFocusState();
      if (state && state.isVisible === true)
        return;
    }
    await cascade.openPanel();
  }
  catch {
  }
}

/**
 * Dispatch a legacy Cascade action to the first product command that accepts it.
 * @param {{ argument: string }} request Bridge request with the existing Cascade action.
 * @returns {Promise<void>} Resolves once one legacy command accepts the action.
 */
async function place(request) {
  await ensureChatPanel();
  let lastErr;
  for (const command of COMMANDS) {
    try {
      await vscode.commands.executeCommand(command, request.argument);
      return;
    }
    catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("chat action command is not available");
}`;

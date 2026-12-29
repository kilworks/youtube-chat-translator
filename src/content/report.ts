import { DISCORD_REPORT_URL, EXT_NAME } from '~/shared/constants';
import { copyAndOpen, translationReport, type ReportLine, type ReportReason } from '~/shared/report';
import { chatDir, chatLang, msg } from './msg';

const DIALOG_ID = 'kt-report';

function version(): string {
  try {
    return `${EXT_NAME} ${chrome.runtime.getManifest().version}`;
  } catch {
    return EXT_NAME; // the options preview outside the extension, or an extension reloaded under the page
  }
}

/**
 * The report of one line. The box shows the exact text that will be copied, so
 * the reader sees what becomes public before pasting it anywhere.
 *
 * A native modal dialog: focus trap, Escape and the top layer come with it, and
 * it touches no chat row, whose height the site's list measures.
 */
export function openReport(line: ReportLine): void {
  document.getElementById(DIALOG_ID)?.remove();
  const box = document.createElement('dialog');
  box.id = DIALOG_ID;
  box.className = 'kt-report-box';
  // The site runs left to right: an Arabic sentence with "Discord" in it read in the wrong order.
  box.dir = chatDir();
  box.lang = chatLang();
  box.addEventListener('close', () => box.remove());
  // The site has single-letter shortcuts: what is typed here stays here.
  for (const type of ['keydown', 'keyup', 'keypress', 'paste'] as const)
    box.addEventListener(type, (e) => e.stopPropagation());

  const title = document.createElement('strong');
  title.id = `${DIALOG_ID}-title`;
  title.textContent = msg('reportTip', 'Report this translation');
  box.setAttribute('aria-labelledby', title.id);

  const reasons = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = msg('reportWhat', 'What is wrong?');
  reasons.appendChild(legend);
  let reason: ReportReason = 'Wrong meaning';
  const choices: [ReportReason, string][] = [
    ['Wrong meaning', msg('reportMeaning', 'Wrong meaning')],
    ['Slang', msg('reportSlang', 'Slang not understood')],
    ['Wrong language', msg('reportLang', 'Wrong language detected')],
    ['Name translated', msg('reportName', 'A name was translated')],
  ];
  for (const [value, name] of choices) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = `${DIALOG_ID}-reason`;
    radio.checked = value === reason;
    radio.addEventListener('change', () => {
      reason = value;
      paint();
    });
    label.append(radio, name);
    reasons.appendChild(label);
  }

  const betterLabel = document.createElement('label');
  betterLabel.className = 'kt-report-field';
  const better = document.createElement('input');
  better.type = 'text';
  better.maxLength = 300;
  better.dir = 'auto';
  better.addEventListener('input', () => paint());
  betterLabel.append(msg('reportBetter', 'What it should say (optional)'), better);

  const text = document.createElement('textarea');
  text.readOnly = true;
  text.rows = 8;
  text.dir = 'auto';

  const note = document.createElement('p');
  note.id = `${DIALOG_ID}-note`;
  note.setAttribute('role', 'status');
  note.textContent = msg('reportNote', 'Nothing is sent from here. Paste this text in a new post on Discord, where anyone can read it.');
  text.setAttribute('aria-labelledby', note.id);

  const row = document.createElement('div');
  row.className = 'kt-ask-row';
  const go = document.createElement('button');
  go.type = 'button';
  go.textContent = msg('reportGo', 'Copy and open Discord');
  go.addEventListener('click', () => {
    void copyAndOpen(text.value, DISCORD_REPORT_URL).then((ok) => {
      if (ok) return box.close();
      note.textContent = msg('reportFail', 'The browser refused the copy. Select the text and copy it yourself.');
      text.select();
    });
  });
  const no = document.createElement('button');
  no.type = 'button';
  no.textContent = msg('usageAskNo', 'No thanks');
  no.addEventListener('click', () => box.close());
  row.append(go, no);

  const paint = (): void => {
    text.value = translationReport(line, reason, better.value, version());
  };
  paint();
  box.append(title, reasons, betterLabel, text, note, row);
  document.body.appendChild(box);
  box.showModal();
}

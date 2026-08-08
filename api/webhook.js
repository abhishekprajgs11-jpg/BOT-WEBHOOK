// api/webhook.js
// Deploy this on Vercel (free). Set as your Telegram bot's webhook URL:
//   https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<your-vercel-app>.vercel.app/api/webhook
//
// Required Vercel Environment Variables (Project Settings -> Environment Variables):
//   TELEGRAM_BOT_TOKEN   - your bot token from @BotFather
//   GITHUB_TOKEN         - a GitHub Personal Access Token with "repo" + "workflow" scope
//   GITHUB_REPO          - "yourusername/your-repo-name"

export default async function handler(req, res) {
  try {
    const update = req.body;
    const msg = update.message;
    if (!msg) return res.status(200).send('ok');

    const chatId = msg.chat.id;
    const botToken = process.env.TELEGRAM_BOT_TOKEN;

    // We only act when the user sends a DOCUMENT (the .txt/.html question file)
    if (!msg.document) {
      await sendMessage(botToken, chatId,
        'Apni questions wali .txt ya .html file bhejo, main video bana dunga.');
      return res.status(200).send('ok');
    }

    // 1. Get a direct download link for the uploaded file from Telegram
    const fileId = msg.document.file_id;
    const fileInfoResp = await fetch(
      `https://api.telegram.org/bot${botToken}/getFile?file_id=${fileId}`
    );
    const fileInfo = await fileInfoResp.json();
    const filePath = fileInfo.result.file_path;
    const fileUrl = `https://api.telegram.org/file/bot${botToken}/${filePath}`;

    // --- Parse Caption for Settings ---
    const caption = msg.caption || '';
    const qpvMatch = caption.match(/\/qpv (\d+)/i);
    const timerMatch = caption.match(/\/timer (\d+)/i);
    const voiceMatch = caption.match(/\/voice (\d+)/i);
    const speedMatch = caption.match(/\/speed ([\d\.]+)/i);
    const ratioMatch = caption.match(/\/ratio (\d+):(\d+)/i);
    const workersMatch = caption.match(/\/workers (\d+)/i);
    const explMatch = caption.match(/\/expl/i) ? "--show-expl" : "";

    const inputs = {
      input_url: fileUrl,
      chat_id: String(chatId),
    };
    if (qpvMatch) inputs.qpv = qpvMatch[1];
    if (timerMatch) inputs.timer = timerMatch[1];
    if (voiceMatch) inputs.voice_idx = voiceMatch[1];
    if (speedMatch) inputs.speed = speedMatch[1];
    if (workersMatch) inputs.workers = workersMatch[1];
    if (explMatch) inputs.show_expl = explMatch;
    
    if (ratioMatch) {
      const w = parseInt(ratioMatch[1]);
      const h = parseInt(ratioMatch[2]);
      if (w === 9 && h === 16) { inputs.width = '1080'; inputs.height = '1920'; }
      else if (w === 16 && h === 9) { inputs.width = '1920'; inputs.height = '1080'; }
      else if (w === 1 && h === 1) { inputs.width = '1080'; inputs.height = '1080'; }
      else { inputs.width = (w * 100).toString(); inputs.height = (h * 100).toString(); }
    }

    // 2. Trigger the GitHub Actions workflow, passing the file URL + chat id
    const ghResp = await fetch(
      `https://api.github.com/repos/${process.env.GITHUB_REPO}/actions/workflows/make-shorts.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ref: 'main',
          inputs: inputs,
        }),
      }
    );

    if (ghResp.ok) {
      let replyMsg = 'File mil gayi. Video ban raha hai, ~2-5 minute lagenge...';
      if (caption) {
        replyMsg += `\nSettings detected:\n- qpv: ${inputs.qpv||'default'}\n- timer: ${inputs.timer||'default'}\n- voice: ${inputs.voice_idx||'default'}\n- ratio: ${inputs.width||'1080'}x${inputs.height||'1920'}\n- show_expl: ${inputs.show_expl ? 'Yes' : 'No'}`;
      }
      await sendMessage(botToken, chatId, replyMsg);
    } else {
      const errText = await ghResp.text();
      await sendMessage(botToken, chatId, 'Kuch galat hua workflow trigger karte waqt.');
      console.error('GitHub dispatch failed:', errText);
    }

    return res.status(200).send('ok');
  } catch (err) {
    console.error(err);
    return res.status(200).send('ok'); // always 200 so Telegram doesn't retry-spam
  }
}

async function sendMessage(botToken, chatId, text) {
  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
}

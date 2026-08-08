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
          inputs: {
            input_url: fileUrl,
            chat_id: String(chatId),
          },
        }),
      }
    );

    if (ghResp.ok) {
      await sendMessage(botToken, chatId,
        'File mil gayi. Video ban raha hai, ~2-5 minute lagenge...');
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

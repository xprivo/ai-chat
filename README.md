<div align="center"> <img src="../../blob/main/public/assets/appassets/xprivo-octopus-blind-min.webp" width="200" alt="xPrivo Mascot" /> </div>

# xPrivo - Privacy-First AI Chat and Search

**(NEW) EUCALYPTUS - xPrivo 5.0** is here. Our biggest release so far, with many new features, improvements and fixes for known bugs. See [What is new in 5.0](https://xprivo.com/blog/en/xprivo-5-eucalyptus/).

xPrivo is an open-source AI chat interface and an independent privacy-first search engine. Use it as a ChatGPT, Perplexity, Gemini or Mistral alternative that puts privacy and control first, or use xPrivo Search as a Google alternative with classic links and no AI. Chat with the pre-configured xPrivo models or connect any local or external AI model with your own API keys. Organise your conversations in workspaces. No account is required.

xPrivo is built for end-to-end encrypted chat sync across your devices with quantum-resistant encryption, and for end-to-end encrypted inference with attestation on confidential computing hardware. Your keys are created on your device, so the server only handles data it cannot read.

Most AI assistants use your chats for training and analysis, and many store them for months "to monitor abuse" not knowing what will actually happen with your private thoughts/fears/ideas and with increasing amount of attacks these chats are more open to leaks than ever before. Even with an opt-out, chats are often anonymised and kept for analytics. xPrivo is private and log-free by default, so your ideas, documents and business data stay yours. What isn't saved, can't be leaked.

**Try the AI chat now at [xprivo.com](https://xprivo.com).** Use our pre-configured xPrivo model, which picks a suitable model for each request from trusted EU-based partners, for example Kolibri-1 from Aleph Alpha, Mistral, DeepSeek, GLM, Kimi, Minimax and Qwen, all with a zero-logging guarantee. You can also add your own AI providers with custom API keys or self-host for complete control.

**Hosted solution**

- Free tier: Daily request quota with occasional non-personalised, non-intrusive ads from vetted partners. Web access included.
- PRO: Higher limits, ad-free experience, access to PRO models for complex tasks and exclusive features such as Zero Trust Mode, audio mode, deeper online research and so on.
- Privacy-first authentication: No account creation. You receive a licence key that serves as your identifier, and your chat history stays on your own devices unless you turn on encrypted sync.

**Sponsorship and donations**

Support xPrivo to help us keep the service free and reach our users through carefully selected, non-personalised, non-intrusive advertising.

- [Learn more about sponsorship and advertising](https://www.xprivo.com/mission/#sponsor)
- [Learn more about donations](https://www.xprivo.com/donate)

Big sponsors:
* [Bunny](https://www.xprivo.com/partnerlink/bunny) - CDN, DDoS protection, S3 buckets and DNS
* [Ionos](https://www.xprivo.com/partnerlink/ionos-ai) - Domains and web hosting

---

## What is new in 5.0 (Eucalyptus)

### Security and privacy
- **Private Mode**: End-to-end encrypted inference with remote attestation on confidential computing. Prompts are encrypted in your browser and only decrypted inside the verified environment.
- **Encrypted chat models**: Additional models with an encrypted transport between your device and the xPrivo gateway.
- **Encrypted multi-device sync**: Sync chats, experts, settings and files across devices. Data is encrypted on your device with before it leaves it. Symmetric encryption of this kind is considered resistant to known quantum attacks, and the sync path uses no public-key exchange.
- **PII redaction (PRO)**: Optionally hide personal data in your prompts before they reach the model.

### Teams
- **Team Storage**: Encrypted shared folders with a team key, groups and per-group permissions. The server never sees folder contents or keys.
- **Team experts**: Share specialised assistants with the whole team or selected groups.
- **Team document template**: Admins can publish one PDF and Word template for all members.

### Documents and files
- **PDF and Word export with templates**: Save your logo, header and footer once and reuse them for every download. Fixed earlier PDF and Word formatting issues.

### Chat and search
- **Memory and location**: Optional, locally controlled personalisation.
- **Thinking blocks, citations and URL context**: See how an answer was formed, check sources and add web pages to a chat.
- **Image support**: Attach and recall images in conversations.
- **Chat defaults and sorting**: Set default behaviour once, search across all chats and sort experts.

---

## Why xPrivo?

xPrivo is for people who want a powerful AI chat without giving up privacy:

- **Privacy-first**: Chats are stored locally in your browser by default. Sync is optional and end-to-end encrypted.
- **Verifiable**: Open source, with attested confidential computing in Zero Trust Mode.
- **Provider agnostic**: Connect any OpenAI-compatible API endpoint.
- **No account required**: Start chatting immediately.
- **Full control**: Self-host or use the hosted version at [xprivo.com](https://xprivo.com).
- **Customisable**: Brand it and theme it the way you like.

Whether you are a developer, researcher, team or privacy-conscious user, xPrivo gives you a clean, modern interface for working with AI models on your terms.

---

## Features

### Core
- Modern chat interface with real-time streaming responses
- Connect any AI provider: local models, OpenAI, Anthropic and more
- Dark and light mode with automatic detection
- Multi-language interface, including English, French, German and Hindi

### Advanced
- File processing: Upload and discuss PDF, CSV, Excel, Word and image files with the @mention system, with optional OCR for scanned PDFs
- Workspaces with custom instructions
- AI Experts: Specialised assistants with custom knowledge, shareable with teams
- Web search with source citations
- Import and export of conversations
- Tone preferences for response style

### User experience
- Fully responsive design for mobile and desktop
- Fast and lightweight, with a minimalistic interface
- Customisable branding and assistant icons
- Available anywhere at [xprivo.com](https://xprivo.com)

---

## Run it locally

```bash
npm install --legacy-peer-deps
npm run dev
```

The `--legacy-peer-deps` flag is needed because of a peer dependency conflict between ESLint and one of its plugins. The file `public/privatemode.wasm` is required for Private Mode and is part of the repository.

## Quick Start / Installation

### Option 1: Use the Hosted Version

Simply visit **[xprivo.com](https://xprivo.com)** and start chatting.

You can then also connect to other AI providers:

1. Go to **Settings > Configure AI Models & Endpoints**
2. Click **Add Provider**
3. Enter your provider details:
   - **Name**: A reference name (e.g., "My OpenAI")
   - **Endpoint URL**: Your API endpoint (e.g., `https://api.aiprovider.com/v1/chat/completions`)
   - **Authorization**: Your API key (e.g., `Bearer sk-...`)
   - **Model**: The model name (e.g., `llama-3.3`, `deepseek`)
4. Start chatting!

> **Note**: When using xprivo.com with certain AI providers, you may need to set up a proxy server to handle CORS. See the [Backend Proxy Setup](#-backend-proxy-setup) section below.

### Option 2: Self-Host

**Prerequisites:**
- Node.js 18 or higher
- npm (comes with Node.js)

**Installation:**

```bash
# Clone the repository
git clone 
cd xprivo-ai-chat

# Install dependencies
npm install

# Start development server
npm run dev
```

The app will open at `http://localhost:5173`

**Configure your default AI provider** in `src/config/setup.ts`:

```typescript
defaultProvider: {
  name: 'Your Provider Name',
  url: 'https://api.yourprovider.com/v1/chat/completions',
  authorization: 'Bearer your-api-key-here',
  model: 'llama-3.3-70b',
  enableWebSearch: false,
  enableSafeWebSearch: true
}
```

> **Important**: When running locally and calling external endpoints, you may encounter CORS issues with some AI providers. See the [Backend Proxy Setup](#-backend-proxy-setup) section to resolve this.

---

## Backend Proxy Setup

### When Do You Need This?

Some API providers (like Openrouter, etc.) may block direct API requests from your browser due to CORS (Cross-Origin Resource Sharing) restrictions. If you encounter CORS errors, you'll need to proxy requests through your own server.
You could set this up with a lightweight Node.js proxy server with an OpenAI-compatible endpoint structure.

Once your "middleman" proxy server is running, you can do the following in the frontend:.

In the chat interface, go to **Settings > Configure AI Models & Endpoints** and add:
- **Name**: MyCoolAiProvider (or your preferred name)
- **Endpoint URL**: `http://localhost:3001/chat`
- **Authorization**: (leave empty or use `Bearer dummy` - auth is handled by proxy)
- **Model**: `llama-3.3` (or your chosen model)

You need to route the models to the correct AI provider in the backend.

---

## Self-Hosting Encrypted Sync

xPrivo syncs chats, experts, settings and files between your devices, encrypted in your browser before they are uploaded. You can run the sync endpoint yourself with your own S3 compatible storage. The [`backend`](backend) folder contains it as a single Node.js file ([`cloudsync-os.js`](backend/auth/cloudsync-os.js)) with no database and no dependencies.

See the [setup guide](backend/README.md) for configuration, the required bucket CORS rule and how to connect the app.

---

## Customization

### Request Configuration

Modify API request parameters globally in `src/config/setup.ts`:

```typescript
apiRequestConfig: {
  temperature: 0.7,
  max_tokens: 2000,
  max_completion_tokens: 4000,
  // ... other parameters
}
```

> **Note**: These settings apply to **all models** in your configuration.

### Branding Your App

**App Name**: Edit translations in `src/translations/index.ts`

**Logo**: Update `menu_icon` path in `src/config/setup.ts` and sidebar logo

**Colors**: Modify `tailwind.config.js` for custom color schemes

### Custom Assistant Avatar

Change the assistant's profile picture:
- Supports PNG, JPG, JPEG, SVG, WebP
- Persists across sessions
- Auto-fallback to default icon

### File Upload Settings

Adjust maximum file size in `src/utils/fileProcessor.ts`:

```typescript
const maxSize = 10 * 1024 * 1024; // 10MB default
```

### Adding Languages

Add new languages in `src/translations/index.ts` by including all required translation keys.

---

## Building for Production

```bash
npm run build
```

The optimized build will be in the `dist/` folder, ready for deployment to any static hosting service (Vercel, Netlify, etc.).

---

## Troubleshooting

### Chat not working?

- Verify your API endpoint URL is correct and .includes the proper path (e.g., `/v1/chat/completions`).
- Confirm your API key/bearer token is valid
- Ensure that the model name matches exactly what your provider expects.
- Check the browser console for error messages.
- Test Cross-Origin Resource Sharing (CORS).
- Check whether it is an OpenAI-compatible API.

### CORS errors?

See the **[Backend Proxy Setup](#-backend-proxy-setup)** section above to proxy requests through your own server.

### File uploads failing?

- Check that the files are under the size limit. This is 10 MB, but this may be increased in newer versions, so check for yourself.
- Verify the file type is supported (PDF, CSV, Excel, DOC)

### Streaming responses not appearing or getting a "Try again later" error?

- Confirm your API endpoint supports Server-Sent Events (SSE).
- Check for CORS issues in the browser console.
- Verify that your proxy server (if using one) is forwarding streaming responses properly.
- Remove any special parameters sent in the header. (Paramters starting with X-...)

---

## Technology Stack

- **React 18** with TypeScript
- **Tailwind CSS** for styling
- **Vite** for lightning-fast development
- **Lucide React** for beautiful icons
- **LocalForage** for local data persistence

---

## License

xPrivo is licensed under AGPL-3.0-or-later, see [LICENSE](LICENSE). Third-party licences are listed in [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

---

## Support the Project

If you find xPrivo useful, please star this repository and report any bugs or suggest new features via the [Issues](../../issues) tab. You can also share it with others who value privacy.

Built with ❤️ for the privacy-conscious community.

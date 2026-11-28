# Agent Huddle Workspace

ធ្វើ web app ឈ្មោះ Somban ឲ្យដូច https://github.com/1l3oth/rex-desk ប៉ុន្តែជា web app រត់លើ browser។ ធ្វើឲ្យល្អបំផុត។

១. រូបរាង
- UI ស្រដៀង Rex Desk៖ sidebar, chat, split view, task និង theme
- រត់លើ browser មាន account ហើយរក្សាទុក chat និង task

២. Settings → AI Accounts (កន្លែងផ្ទុក account AI)
- Gemini៖ sign in តាម Google
- Claude៖ បញ្ចូល API key
- Codex/OpenAI៖ បញ្ចូល API key
- Gateway API៖ ដូចជា OpenRouter
- មានប៊ូតុង Test និង Disconnect ហើយ key រក្សាទុកដោយសុវត្ថិភាព
- កុំដាក់ Lovable AI
- ពេលចូលលើកដំបូង មានការណែនាំឲ្យភ្ជាប់ account យ៉ាងហោចណាស់មួយ

៣. Agent AI
- Agent នីមួយៗជ្រើស account និង model ផ្ទាល់ខ្លួន
- Claude និង Gemini ជជែក និងចែកការងារគ្នាក្នុង group chat បាន

៤. បន្ទប់ប្រជុំ (នៅខាងលើ ឬកន្លែងណាមួយក្នុង chat / group chat)
- បើកការប្រជុំ ដាក់តួនាទីឲ្យ agent ដូចជា CEO, HR ឬអ្នកគ្រប់គ្រង ហើយដាក់ប្រធានបទ ឧទាហរណ៍ "Social media យើងកំពុង down ត្រូវធ្វើម៉េចដើម្បីធ្វើវាបន្ថែមទៀត?"
- Agent ជជែកគ្នាថា បញ្ហានេះមកពីអ្វី ដោះស្រាយយ៉ាងម៉េច ហានិភ័យអ្វី
- កំណត់ម៉ោងប្រជុំ ឧទាហរណ៍ ១០ នាទី ពួកគេធ្វើការរហូតដល់អស់ម៉ោង ហើយអ្នកមើលការជជែកផ្ទាល់បាន
- ចប់ការប្រជុំ ទទួលបាន report សរុប មានមូលហេតុ ដំណោះស្រាយ ១ ២ ៣ ៤ និងចំណុចដែលគួរយក
- ការប្រជុំនីមួយៗ អ្នកជ្រើសសិទ្ធិឲ្យ agent បាន៖ ណែនាំប៉ុណ្ណោះ, ធ្វើកិច្ចការតូចៗដោយខ្លួនឯង (កិច្ចការធំសុំការអនុញ្ញាតជាមុន), ឬសម្រេចចិត្ត និងធ្វើតាមចំណុចទាំងអស់ដោយខ្លួនឯង

៥. Browser នៅក្នុង app
- Browser មួយរត់លើ cloud (ដូចជា Browserbase ឬ Steel ប្រើ API key របស់សេវានោះ) បង្ហាញក្បែរ chat
- Agent ប្រើ browser រួមគ្នា តែបើក tab បានច្រើន ហើយ tab នីមួយៗមានស្លាកឈ្មោះ agent
- មើល agent ធ្វើការផ្ទាល់ (បញ្ជា mouse និងចុច) ហើយចូលបញ្ជាខ្លួនឯងបានពេលត្រូវ login ឬដោះ captcha
- Sign in ម្តង ដូចជា Facebook ប្រើបានគ្រប់ tab ហើយរក្សា login ទុកសម្រាប់ថ្ងៃក្រោយ
- អ្នក ឬ agent បិទ tab បាន ប៉ុន្តែ browser មិនដាច់ទេ

៦. បន្ថែម
- ប៊ូតុងបញ្ឈប់បន្ទាន់ ពេល agent ធ្វើការដោយខ្លួនឯង
- ប្រវត្តិសកម្មភាព កត់ត្រារាល់អ្វីដែល agent បានធ្វើ
- ដែនកំណត់ចំណាយ API សម្រាប់ការប្រជុំនីមួយៗ

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://agent-huddle-workspace.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/580cac86-fcbb-490e-a18a-bd35ed60d150).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

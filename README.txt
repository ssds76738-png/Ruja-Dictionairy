RUJA DICTIONARY — RENDER WEB SERVICE

Render service type: Web Service
Runtime: Node
Build Command: npm install
Start Command: npm start
Environment: Node.js

Deploy:
1. Upload/push the contents of this folder to your GitHub repository.
2. In Render, create a new Web Service and connect that repository.
3. Set Build Command to: npm install
4. Set Start Command to: npm start
5. Deploy.

The server listens on process.env.PORT and 0.0.0.0, as required by Render.

Admin passcode: 4413

Note: The passcode is checked in browser-side JavaScript and is not secure for a public production website. A real secure admin panel needs server-side authentication and persistent server-side storage. Dictionary additions currently use browser localStorage, so they are stored per visitor/browser rather than shared with every visitor.

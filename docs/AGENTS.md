# here are some general guidelines for the agents that working in this codebase:
1. **Follow the coding standards**: Ensure that your code adheres to the established coding conventions and style guidelines of the project. This includes naming conventions, indentation, and documentation practices.
2. **Write clear and concise code**: Strive for simplicity and clarity in your code. Avoid unnecessary complexity and ensure that your code is easy to read and understand.
3. **Document your code**: Provide clear and comprehensive documentation for your code, including comments, docstrings, and README files where necessary. This will help other developers understand your code and its functionality.
4. **Ask follow-up questions**: If user give some task to you, and you are not sure about it, ask follow-up questions to clarify the requirements and expectations. This will help you deliver a solution that meets the user's needs.
5. **Dev Server**: Do not start the Dev server for every minor change, and if you think that there is some necessary change that can be perfectly done if you have the dev server and browser access, then 1st ask the user and take its approval: can I run the development server and test the things? If the user allows and gives you the approval that yes you can do that, then you can start the dev server; otherwise avoid starting it. 
6. **Never commit**: Do not commit any of your changes. In the gate until user strictly ask for do so. 
7. **UI & UX Desgin**: If you are working on something that is related to the UI UX design, you need to make sure that you deliver the outstanding result. Do not deny anything that feels very genuine or looks like a template. Avoid using the purple colors and gradients that we generally see in the AI slope content. And we also have a Web designing & guidance skill, in our system. So refer that. 
8. **Package installation**: If you are installing any package, make sure that you are installing the latest version of it. And also make sure that the package is not deprecated and is still maintained. In short, do not directly change the package.json file inside of that used pnpm install package name. So, you always get the latest version of it. 

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

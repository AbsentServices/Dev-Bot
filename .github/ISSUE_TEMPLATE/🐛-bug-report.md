---
name: "\U0001F41B Bug Report"
about: Report a broken command, crash, or unexpected behavior in Dev-Bot
title: ''
labels: bug
assignees: ''
type: Bug

---

name: 🐛 Bug Report
description: Report a broken command, crash, or unexpected behavior in Dev-Bot
title: "[Bug]: "
labels: ["bug", "needs-triage"]
body:
  - type: markdown
    attributes:
      value: |
        Thanks for helping improve **Dev-Bot**! Please fill out as much of this form as possible so we can reproduce and fix the issue quickly.

  - type: textarea
    id: description
    attributes:
      label: Bug Summary
      description: A clear and concise description of what went wrong.
      placeholder: Example: Running /ping throws an unhandled interaction error when the bot is in a new server.
    validations:
      required: true

  - type: textarea
    id: steps
    attributes:
      label: Steps to Reproduce
      description: List the exact steps required to trigger the bug.
      placeholder: |
        1. Run `npm run deploy` and `npm start`
        2. Use `/ping` in a text channel
        3. Observe the console output or Discord reply
    validations:
      required: true

  - type: textarea
    id: expected
    attributes:
      label: Expected Behavior
      description: What should have happened instead?
      placeholder: Bot replies with roundtrip latency in milliseconds.
    validations:
      required: true

  - type: textarea
    id: actual
    attributes:
      label: Actual Behavior
      description: What actually happened? Include any error messages or stack traces (redact any tokens or secrets).
      placeholder: |
        Bot shows "There was an error executing this command!" and logs:
        TypeError: ...
    validations:
      required: true

  - type: dropdown
    id: environment
    attributes:
      label: Where did this happen?
      options:
        - Local development fork (`npm start`)
        - Production / hosted instance
        - Both
    validations:
      required: true

  - type: input
    id: versions
    attributes:
      label: Node.js & discord.js Versions
      description: Run `node -v` and check `package.json` for `discord.js`.
      placeholder: "Node.js v22.x.x, discord.js v14.16.3"
    validations:
      required: false

  - type: checkboxes
    id: checklist
    attributes:
      label: Pre-submission Checklist
      options:
        - label: I removed or redacted any bot tokens, client IDs, or private server IDs from my logs.
          required: true
        - label: I searched existing issues to make sure this bug has not already been reported.
          required: true

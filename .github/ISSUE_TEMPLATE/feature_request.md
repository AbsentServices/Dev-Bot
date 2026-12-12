name: ✨ Feature Request
description: Propose a new slash command, event handler, or improvement for Dev-Bot
title: "[Feature]: "
labels: ["enhancement", "needs-triage"]
body:
  - type: markdown
    attributes:
      value: |
        Thanks for suggesting a new idea for **Dev-Bot**! Share how this feature helps the bot and how it should behave.

  - type: textarea
    id: problem
    attributes:
      label: Problem or Use Case
      description: What problem does this solve, or what gap does this fill in Dev-Bot?
      placeholder: Example: Contributors want a quick way to check bot uptime and latency from Discord.
    validations:
      required: true

  - type: textarea
    id: solution
    attributes:
      label: Proposed Command or Behavior
      description: Describe the slash command name, options, or event behavior you have in mind.
      placeholder: |
        Add `src/commands/status.js` with `/status` showing uptime, ping, and server count.
    validations:
      required: true

  - type: dropdown
    id: category
    attributes:
      label: Feature Type
      options:
        - New slash command (`src/commands/`)
        - Event listener (`src/events/`)
        - Core bot / workflow improvement
        - Documentation or template update
    validations:
      required: true

  - type: textarea
    id: alternatives
    attributes:
      label: Alternatives Considered
      description: Did you consider another approach or existing command?
      placeholder: Extending `/ping` instead of adding a separate `/status` command.
    validations:
      required: false

  - type: checkboxes
    id: checklist
    attributes:
      label: Pre-submission Checklist
      options:
        - label: I searched existing issues and pull requests to check for duplicates.
          required: true
        - label: I am willing to open a pull request for this feature (optional to check).
          required: false
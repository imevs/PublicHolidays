# Agent Rules & Preferences

- **Subagent Delegation**: Describe the solution first, then immediately delegate code fixes and implementation tasks to a `flash` subagent (`invoke_subagent` with `TypeName: "self"`, `Model: "flash"`) **in the same turn** — never end a turn claiming delegation without actually emitting the `invoke_subagent` tool call (unless explicitly waiting for user approval or clarification). When continuing an existing subagent's task, switch it to or invoke it with `Model: "flash"`.
- **Screenshots & Visual Checks**: Do not launch the browser subagent to take screenshots unless explicitly asked by the user.

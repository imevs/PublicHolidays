# Agent Rules & Preferences

- **Subagent Delegation**: Describe the solution first, then always delegate code fixes and implementation tasks to a `flash` subagent (`invoke_subagent` with `TypeName: "self"`, `Model: "flash"`). When continuing an existing subagent's task, switch it to or invoke it with `Model: "flash"`.
- **Screenshots & Visual Checks**: Do not launch the browser subagent to take screenshots unless explicitly asked by the user.

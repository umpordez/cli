---
name: keep-a-lesson
description: Turns a correction or a repeated mistake into something that prevents the next one, and says how to write a skill here. Use when the owner corrects the same thing twice, asks to remember a rule, or asks to create or change a skill or AGENTS.md.
---

# Keep a lesson

A written rule has to be read, remembered and obeyed. A check does not.
Take the first line that can hold the lesson:

1. **The type.** Make the wrong call impossible to write.
2. **Lint or a test.** A new border is an entry in
   `no-restricted-imports`; a rule about the files is a test that reads
   them.
3. **Shared code.** The right way becomes the only function there is.
4. **A line in `AGENTS.md`,** when every task needs it. It is loaded
   every time, so each line there has a cost.
5. **A skill,** when only one kind of task needs it.
6. **Nowhere,** when it happened once and will not again.

Fix what is there today along with the rule. When a check replaces a
written rule, delete the rule. The owner decides what becomes a rule:
show the text before you write it, unless they asked for it.

## Write a skill

```
.agents/skills/<name>/SKILL.md     the skill, read by every agent
.claude/skills/<name>              a link to that folder, for Claude Code
```

```bash
mkdir -p .agents/skills/<name> .claude/skills
ln -s ../../.agents/skills/<name> .claude/skills/<name>
```

`umpordez update` also makes the links that are missing.

- `name` is the folder: lowercase, digits and hyphens.
- `description` is all an agent sees before opening it. Say what it
  does, then "Use when" with the words a person would use. It is always
  loaded: three sentences at most.
- The body is steps, in order, for someone who knows how to program
  and does not know this project. Under 150 lines.
- Point to the file that is the example. Pasted code gets old, and the
  file does not.
- Write each rule in one place, and link to it from the others.
- Delete each sentence that would not change what an agent does.
- Add its row to the table of skills in `AGENTS.md`.

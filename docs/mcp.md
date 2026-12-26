# Storelit as an MCP server

`storelit mcp` offers the commands of Storelit as tools to any program that speaks the Model Context Protocol, such as Claude
Code, Claude Desktop or Cursor. If your agent can run commands and has the `/storelit` skill, you do not need this. It is for
programs without a terminal, and for agents that should see their previews without opening a file.

## Set up

Storelit must be installed, so that `storelit --version` answers. Then tell your program to start it:

```sh
claude mcp add storelit -- storelit mcp      # Claude Code
```

Most others have a JSON file for this:

```json
{ "mcpServers": { "storelit": { "command": "storelit", "args": ["mcp"] } } }
```

If the program says that it cannot find `storelit`, give the full path that `which storelit` prints. A program started from the desktop
often knows fewer folders than your terminal. The same goes for the browser that draws: name it with `STORELIT_BROWSER` under `env`.

Then ask for what you want, for example "Make Play Store pictures for Loam from the screenshots in /home/me/loam/shots". An agent without a
terminal cannot take screenshots of your app, so tell it where they are.

## The tools

| Tool                             | Does                                                                      |
| -------------------------------- | ------------------------------------------------------------------------- |
| `guide`                          | The guide for agents, the same as the skill's                             |
| `list`                           | Projects, kits, templates, mockups, films, devices, fonts                 |
| `create`, `add`, `show`          | A project, its captures and logo, what is in it                           |
| `set`                            | Changes words, colours, templates, devices, layers, scenes, films         |
| `check`                          | What an export would write, and what is missing                           |
| `cut`                            | Cuts a card or button out of a capture, for templates to show larger      |
| `preview`                        | Draws the pictures and hands them to the agent                            |
| `export`                         | Writes the files to `~/Storelit/<project>/exports/`                       |
| `template_show`, `template_save` | Designs, templates, mockups and films of your own                         |
| `job`                            | Waits for work that takes long, such as a film in real light, or stops it |
| `doctor`                         | Which browser draws, and what it can do                                   |

They are the commands of `storelit help` and take the same options. `show`, `set`, `check`, `preview` and `export` also take the
address of one mockup or film on one device, such as `mockups/samsung-fold/under-leaves`: what is changed there changes on no other device. You can have the project open in the editor at the same time: it shows
what the agent changes, and keeps what you change.

## Good to know

- It talks to the program that started it over standard input and output. Only its own hidden browser reaches it on this
  computer, at 127.0.0.1 and with a key made for that run. It sends
  nothing anywhere. What your agent's program sends to its own model, previews included, is up to that program.
- `preview` with `still` draws one frame of a film exactly as `export` will, in the quality asked for, and says how long the
  whole film takes. So an agent can tell you before it starts.
- It ends with that program. A film that is not finished by then is not written.
- Many programs give up on a tool after a minute. So after 45 seconds the answer is a job, and the work goes on.
  `STORELIT_WAIT` sets other seconds.
- Some programs refuse an answer of more than about a million characters. So the pictures of one answer stay below that: the
  more there are, the lighter and smaller they get. The file it names is always full size.
- Pictures are drawn one after the other by one hidden browser, which is closed after a minute without work.

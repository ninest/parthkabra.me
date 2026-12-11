// Reads a ` ```component:messages ` fence: a conversation shown as chat bubbles. The syntax follows
// Onlyme's Messages: a line that starts at the margin with `>> ` is Sent (by me), one with `<< ` is
// Received, optionally from a named sender written before ` | `, as in `<< Claude | Sure`. Unlike
// Onlyme, a message runs on over every line until the next marker, so it can hold paragraphs, lists
// and code, which a prompt or an AI's answer needs:
//
//   >> Write me a haiku about databases.
//   << Claude | Rows in quiet stacks,
//   an index points the way home.
//
//   Want another?
//   >> Yes please
//
// A Received message with no name, straight after another Received one, keeps that one's sender.
// Consecutive messages from the same side and sender make a Group, drawn as bubbles in quick succession.
// A message that's only images (`![Alt](photo.png)`, one or more) is a Photo for each, drawn as the
// picture itself with no bubble around it, as iMessage does.

export type Message = { body: string; photo: boolean };
export type Group = { kind: "sent" | "received"; sender: string | null; messages: Message[] };

const MARKER = /^(>>|<<)[ \t]+(.*)$/;
const SEPARATOR = " | ";

/** Fence text `text` as Groups of Messages, in order. Text before the first marker is ignored. */
export function readMessages(text: string): Group[] {
  const groups: Group[] = [];
  let current: string[] | null = null;
  const close = () => {
    const last = groups.at(-1)?.messages.at(-1);
    if (last && current) last.body = current.join("\n").trim();
    current = null;
  };

  for (const line of text.split("\n")) {
    const m = MARKER.exec(line);
    if (!m) {
      current?.push(line);
      continue;
    }
    close();
    const kind = m[1] === ">>" ? "sent" : "received";
    let rest = m[2]!;
    let sender: string | null = null;
    const at = rest.indexOf(SEPARATOR);
    if (kind === "received" && at !== -1) {
      sender = rest.slice(0, at).trim() || null;
      rest = rest.slice(at + SEPARATOR.length);
    } else if (kind === "received" && /^\S.*\s\|$/.test(rest.trimEnd())) {
      // `<< Claude |` with the answer starting on the next line
      sender = rest.trimEnd().slice(0, -2).trim();
      rest = "";
    }
    const prev = groups.at(-1);
    if (kind === "received" && sender === null && prev?.kind === "received") sender = prev.sender;
    const group =
      prev && prev.kind === kind && prev.sender === sender
        ? prev
        : (groups.push({ kind, sender, messages: [] }), groups.at(-1)!);
    group.messages.push({ body: "", photo: false });
    current = [rest];
  }
  close();
  for (const g of groups) g.messages = g.messages.filter((m) => m.body !== "").flatMap(photos);
  return groups.filter((g) => g.messages.length > 0);
}

const IMAGE = /!\[[^\]]*\]\([^)]*\)/g;

/** Message `m` as one Photo per image when it's nothing but images, or else as it is. */
function photos(m: Message): Message[] {
  const images = m.body.match(IMAGE);
  if (!images || m.body.replace(IMAGE, "").trim() !== "") return [m];
  return images.map((body) => ({ body, photo: true }));
}

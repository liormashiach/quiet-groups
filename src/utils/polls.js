// Rebuilds poll options after an edit. Options whose text is unchanged keep
// their id, and with it their votes (poll_votes.option_key holds that id).
// The database withdraws the votes of options that were removed or reworded.
export function mergePollOptions(poll, texts) {
  const existing = (poll?.options || []).map((opt, idx) => {
    const isObj = typeof opt === "object" && opt !== null;
    return {
      id: isObj && opt.id !== undefined ? opt.id : idx,
      text: getPollOptionText(opt),
    };
  });

  let nextId = existing.reduce((max, o) => Math.max(max, Number(o.id) || 0), 0);
  const unused = [...existing];

  return texts.map((text) => {
    const matchIdx = unused.findIndex((o) => o.text === text);
    if (matchIdx >= 0) return unused.splice(matchIdx, 1)[0];
    nextId += 1;
    return { id: nextId, text };
  });
}

export function getPollOptionText(opt) {
  return typeof opt === "object" && opt !== null
    ? opt.text || opt.title || ""
    : String(opt);
}

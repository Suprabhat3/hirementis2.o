type Topic = { title: string; summary?: string; tags: string[]; outline: { topics?: string[] } | null };

const STOP_WORDS = new Set(["of", "in", "to", "on", "an", "or", "and", "the", "for", "with", "how", "using", "into", "from", "basics", "fundamentals"]);

export function topicMatcher(topic: Topic) {
  const moduleWords = words([topic.title, topic.summary ?? "", ...topic.tags, ...(topic.outline?.topics ?? [])].join(" "));
  return (...texts: string[]) => texts.some((text) => [...words(text)].some((word) => moduleWords.has(word)));
}

function words(text: string) {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9+#.]+/)
      .map((word) => word.replace(/^\.+|\.+$/g, ""))
      .filter((word) => word.length >= 2 && !STOP_WORDS.has(word)),
  );
}

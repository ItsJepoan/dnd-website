import { useState } from "react";
import { Link } from "react-router";

export type OptionGuide = {
  title: string;
  intro?: string;
  items: {
    name: string;
    level: number;
    source?: string;
    prerequisite?: string;
    ua?: boolean;
    cost?: string;
    ki?: number;
    spell?: string;
    text: string[];
  }[];
};

export function ClassOptions({ guide, spellLink }: {
  guide: OptionGuide;
  spellLink: (name: string) => string | undefined;
}) {
  const [query, setQuery] = useState("");
  const matches = guide.items.filter(item =>
    [item.name, item.prerequisite, item.source, item.spell, ...item.text]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  const levels = [...new Set(matches.map(item => item.level))].sort((a,b) => a-b);
  return (
    <section id="class-options" tabIndex={-1}>
      <h2>{guide.title}</h2>
      {guide.intro && <p>{guide.intro}</p>}
      <label className="book-search">
        <input type="search" aria-label={"Search " + guide.title}
          placeholder="Search names, requirements or descriptions"
          value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      {!matches.length && <p role="status">No matching options.</p>}
      {levels.map(level => <div key={level}>
        <h3>Level {level}</h3>
        {matches.filter(item => item.level === level).map(item => {
          const spell = item.spell && spellLink(item.spell);
          return <details className="book-variants" key={item.name + item.source}>
            <summary>{item.name}{item.ua && " (UA)"}
              {item.ki !== undefined && " · " + item.ki + " ki"}
            </summary>
            {item.source && <small>{item.source}</small>}
            {item.cost && <p><strong>{item.cost}</strong></p>}
            {item.prerequisite && <p><strong>Requires</strong> {item.prerequisite}</p>}
            {item.text.map((line,i) => <p key={i}>{line}</p>)}
            {spell && <Link className="book-cross" to={spell}>View {item.spell} →</Link>}
          </details>;
        })}
      </div>)}
    </section>
  );
}

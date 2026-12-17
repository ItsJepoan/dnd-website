type Infusion = {
  name: string;
  level: number;
  item?: string;
  playtest: boolean;
  text: string[];
  servant?: { stats: string[]; abilities: string[][]; traits: string[] };
  tables?: { level: number; items: { name: string; attunement: boolean }[] }[];
};

export type InfusionGuide = { intro: string[]; options: Infusion[] };

export function Infusions({ guide }: { guide: InfusionGuide }) {
  return (
    <section id="infusions" tabIndex={-1}>
      <h2>Artificer Infusions</h2>
      {guide.intro.map(line => <p key={line}>{line}</p>)}
      {[...new Set(guide.options.map(o => o.level))].sort((a,b) => a-b).map(level =>
        <div key={level}>
          <h3>Level {level}</h3>
          {guide.options.filter(o => o.level === level).map(option =>
            <details className="book-variants" key={option.name}>
              <summary>{option.name}</summary>
              {option.playtest && <strong>Unearthed Arcana · Playtest</strong>}
              {option.item && <p><strong>Item</strong> · {option.item}</p>}
              {option.text.map((line,i) => <p key={i}>{line}</p>)}
              {option.servant && <>
                <h4>Homunculus Servant statistics</h4>
                {option.servant.stats.map(line => <p key={line}>{line}</p>)}
                <div className="book-table" tabIndex={0}>
                  <table aria-label="Homunculus ability scores">
                    <thead><tr>{option.servant.abilities[0].map(stat => <th key={stat}>{stat}</th>)}</tr></thead>
                    <tbody><tr>{option.servant.abilities[1].map((score,i) => <td key={i}>{score}</td>)}</tr></tbody>
                  </table>
                </div>
                {option.servant.traits.map(line => ["Actions","Reactions"].includes(line)
                  ? <h4 key={line}>{line}</h4> : <p key={line}>{line}</p>)}
              </>}
              {option.tables?.map(table =>
                <div key={table.level}>
                  <h4>Level {table.level} · Replicable magic items</h4>
                  <div className="book-table" tabIndex={0}>
                    <table aria-label={"Level "+table.level+" replicable items"}>
                      <thead><tr><th>Magic item</th><th>Attunement</th></tr></thead>
                      <tbody>{table.items.map(item =>
                        <tr key={item.name}><td>{item.name}</td><td>{item.attunement?"Yes":"No"}</td></tr>
                      )}</tbody>
                    </table>
                  </div>
                </div>
              )}
            </details>
          )}
        </div>
      )}
    </section>
  );
}

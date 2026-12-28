import { useEffect, useMemo, useState } from 'react';

interface TeamMember {
  id: number;
  name: string;
  sprite: string;
  types: string[];
  bst: number;
}

interface PokemonIndexItem {
  name: string;
  id: number;
}

const STORAGE_KEY = 'pokesynergy-team-v1';

const PRESETS = ['charizard', 'garchomp', 'gengar', 'lucario', 'gardevoir', 'greninja'];

const ALL_TYPES = [
  'normal', 'fire', 'water', 'electric', 'grass', 'ice',
  'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
  'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy',
];

const TYPE_COLORS: Record<string, string> = {
  normal: 'bg-stone-500', fire: 'bg-orange-500', water: 'bg-sky-500', electric: 'bg-yellow-400 text-slate-950',
  grass: 'bg-emerald-500', ice: 'bg-cyan-400 text-slate-950', fighting: 'bg-red-700', poison: 'bg-purple-600',
  ground: 'bg-amber-700', flying: 'bg-indigo-400', psychic: 'bg-pink-500', bug: 'bg-lime-600',
  rock: 'bg-yellow-700', ghost: 'bg-violet-700', dragon: 'bg-indigo-600', dark: 'bg-slate-700',
  steel: 'bg-slate-400 text-slate-950', fairy: 'bg-rose-400 text-slate-950',
};

// Defensive multiplier chart: defendingType -> { attackingType -> multiplier }
const WEAKNESSES: Record<string, string[]> = {
  normal: ['fighting'],
  fire: ['water', 'ground', 'rock'],
  water: ['electric', 'grass'],
  electric: ['ground'],
  grass: ['fire', 'ice', 'poison', 'flying', 'bug'],
  ice: ['fire', 'fighting', 'rock', 'steel'],
  fighting: ['flying', 'psychic', 'fairy'],
  poison: ['ground', 'psychic'],
  ground: ['water', 'grass', 'ice'],
  flying: ['electric', 'ice', 'rock'],
  psychic: ['bug', 'ghost', 'dark'],
  bug: ['fire', 'flying', 'rock'],
  rock: ['water', 'grass', 'fighting', 'ground', 'steel'],
  ghost: ['ghost', 'dark'],
  dragon: ['ice', 'dragon', 'fairy'],
  dark: ['fighting', 'bug', 'fairy'],
  steel: ['fire', 'fighting', 'ground'],
  fairy: ['poison', 'steel'],
};

const RESISTANCES: Record<string, string[]> = {
  normal: [],
  fire: ['fire', 'grass', 'ice', 'bug', 'steel', 'fairy'],
  water: ['fire', 'water', 'ice', 'steel'],
  electric: ['electric', 'flying', 'steel'],
  grass: ['water', 'electric', 'grass', 'ground'],
  ice: ['ice'],
  fighting: ['bug', 'rock', 'dark'],
  poison: ['grass', 'fighting', 'poison', 'bug', 'fairy'],
  ground: ['poison', 'rock'],
  flying: ['grass', 'fighting', 'bug'],
  psychic: ['fighting', 'psychic'],
  bug: ['grass', 'fighting', 'ground'],
  rock: ['normal', 'fire', 'poison', 'flying'],
  ghost: ['poison', 'bug'],
  dragon: ['fire', 'water', 'electric', 'grass'],
  dark: ['ghost', 'dark'],
  steel: ['normal', 'grass', 'ice', 'flying', 'psychic', 'bug', 'rock', 'dragon', 'steel', 'fairy'],
  fairy: ['fighting', 'bug', 'dark'],
};

const IMMUNITIES: Record<string, string[]> = {
  normal: ['ghost'], ground: ['electric'], flying: ['ground'],
  ghost: ['normal', 'fighting'], dark: ['psychic'], steel: ['poison'], fairy: ['dragon'],
};

function getMultiplier(attackType: string, defTypes: string[]): number {
  return defTypes.reduce((mult, defType) => {
    if (IMMUNITIES[defType]?.includes(attackType)) return 0;
    if (WEAKNESSES[defType]?.includes(attackType)) return mult * 2;
    if (RESISTANCES[defType]?.includes(attackType)) return mult * 0.5;
    return mult;
  }, 1);
}

export default function App() {
  const [team, setTeam] = useState<TeamMember[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as TeamMember[]) : [];
    } catch {
      return [];
    }
  });
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pokemonIndex, setPokemonIndex] = useState<PokemonIndexItem[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(team));
  }, [team]);

  useEffect(() => {
    fetch('https://pokeapi.co/api/v2/pokemon?limit=1500')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.results)) {
          setPokemonIndex(
            data.results.map((item: { name: string; url: string }) => {
              const parts = item.url.split('/').filter(Boolean);
              const id = Number(parts[parts.length - 1]) || 0;
              return { name: item.name, id };
            })
          );
        }
      })
      .catch(() => {});
  }, []);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return pokemonIndex
      .filter((p) => p.name.includes(q) || String(p.id).startsWith(q))
      .slice(0, 8);
  }, [query, pokemonIndex]);

  async function addPokemon(nameOrId: string) {
    const clean = nameOrId.trim().toLowerCase();
    if (!clean) return;
    if (team.length >= 6) {
      setError('Your team already has 6 Pokémon. Remove one to add another.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(clean)}`);
      if (!res.ok) {
        setError(`Pokémon "${nameOrId}" not found.`);
        return;
      }
      const data = await res.json();
      if (team.some((p) => p.id === data.id)) {
        setError(`${data.name} is already in your team!`);
        return;
      }
      const bst = (data.stats as { base_stat: number }[]).reduce((sum, s) => sum + s.base_stat, 0);
      const member: TeamMember = {
        id: data.id,
        name: data.name,
        sprite: data.sprites?.other?.['official-artwork']?.front_default || data.sprites?.front_default || '',
        types: (data.types as { type: { name: string } }[]).map((t) => t.type.name),
        bst,
      };
      setTeam((prev) => [...prev, member]);
      setQuery('');
      setShowDropdown(false);
    } catch {
      setError('Unable to reach PokéAPI. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function removePokemon(id: number) {
    setTeam((prev) => prev.filter((p) => p.id !== id));
  }

  const synergy = useMemo(() => {
    return ALL_TYPES.map((atk) => {
      let weakCount = 0;
      let resistCount = 0;
      team.forEach((member) => {
        const m = getMultiplier(atk, member.types);
        if (m > 1) weakCount++;
        if (m < 1) resistCount++;
      });
      return { type: atk, weakCount, resistCount, net: resistCount - weakCount };
    });
  }, [team]);

  const majorWeaknesses = synergy.filter((s) => s.weakCount >= 2 && s.net < 0);
  const avgBst = team.length ? Math.round(team.reduce((s, p) => s + p.bst, 0) / team.length) : 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-b from-rose-500 to-white text-xs font-bold text-slate-950 ring-2 ring-slate-700">
              P
            </div>
            <span className="text-lg font-bold tracking-tight">Poké<span className="text-rose-400">Synergy</span></span>
          </div>
          <span className="text-xs text-slate-400">{team.length} / 6 Team Slots · Avg BST: {avgBst}</span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {/* Search & Presets */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (suggestions.length > 0 && !/^\d+$/.test(query.trim())) {
                addPokemon(suggestions[0].name);
              } else {
                addPokemon(query);
              }
            }}
            className="relative flex flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <input
                value={query}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="Search Pokémon by name or ID (e.g. char, pika, 25)..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm outline-none focus:border-rose-400"
              />
              {showDropdown && suggestions.length > 0 && (
                <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-700 bg-slate-900 py-1 shadow-xl">
                  {suggestions.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onMouseDown={() => addPokemon(s.name)}
                        className="flex w-full items-center justify-between px-4 py-2 text-left text-sm capitalize text-slate-200 transition hover:bg-slate-800 hover:text-white"
                      >
                        <span>{s.name.replace(/-/g, ' ')}</span>
                        <span className="font-mono text-xs text-slate-500">#{String(s.id).padStart(4, '0')}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="submit"
              disabled={loading || team.length >= 6}
              className="rounded-xl bg-rose-500 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-400 disabled:opacity-50"
            >
              {loading ? 'Searching...' : '+ Add to Team'}
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Quick add:</span>
            {PRESETS.map((name) => (
              <button
                key={name}
                onClick={() => addPokemon(name)}
                disabled={loading || team.length >= 6}
                className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs capitalize text-slate-300 transition hover:border-rose-400 hover:text-white disabled:opacity-40"
              >
                {name}
              </button>
            ))}
            {team.length > 0 && (
              <button
                onClick={() => setTeam([])}
                className="ml-auto text-xs text-rose-400 hover:text-rose-300"
              >
                Clear Team
              </button>
            )}
          </div>

          {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
        </section>

        {/* Team Grid */}
        <section className="mt-8 grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => {
            const member = team[idx];
            if (!member) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="flex min-h-[200px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-4 text-xs text-slate-600"
                >
                  Slot {idx + 1}
                </div>
              );
            }
            return (
              <div
                key={member.id}
                className="relative flex flex-col items-center rounded-2xl border border-slate-800 bg-slate-900 p-4 text-center"
              >
                <button
                  onClick={() => removePokemon(member.id)}
                  className="absolute right-2.5 top-2 text-xs text-slate-500 transition hover:text-rose-400"
                  title="Remove"
                >
                  ✕
                </button>
                <img src={member.sprite} alt={member.name} className="h-24 w-24 object-contain" />
                <p className="mt-2 text-sm font-semibold capitalize text-white">{member.name.replace(/-/g, ' ')}</p>
                <p className="text-[11px] text-slate-500">BST {member.bst}</p>
                <div className="mt-2 flex flex-wrap justify-center gap-1">
                  {member.types.map((t) => (
                    <span
                      key={t}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${TYPE_COLORS[t] || 'bg-slate-700'}`}
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        {/* Synergy Analysis */}
        <section className="mt-8 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-semibold text-white">Type Synergy Analysis</h2>
              <p className="text-xs text-slate-400">Defensive coverage across all 18 attacking types.</p>
            </div>
            {majorWeaknesses.length > 0 && (
              <span className="rounded-full bg-rose-500/20 px-3 py-1 text-xs font-medium text-rose-300">
                ⚠ Major weaknesses: {majorWeaknesses.map((w) => w.type).join(', ')}
              </span>
            )}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
            {synergy.map((s) => (
              <div
                key={s.type}
                className={`rounded-xl border p-3 text-center text-xs ${
                  s.weakCount >= 2 && s.net < 0
                    ? 'border-rose-500/40 bg-rose-500/10'
                    : s.resistCount >= 2 && s.net > 0
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${TYPE_COLORS[s.type]}`}>
                  {s.type}
                </span>
                <div className="mt-2 flex justify-center gap-3 text-[11px]">
                  <span className="text-rose-400">Weak: {s.weakCount}</span>
                  <span className="text-emerald-400">Res: {s.resistCount}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

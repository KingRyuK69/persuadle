import { GUILD_LIFE } from "./content";

export function GuildLife() {
  return (
    <section id="guild">
      <div className="relative flex h-[85svh] items-end overflow-hidden">
        <img
          src="/art/guild.webp"
          alt="The guild hall of Lanternrest at dusk"
          loading="lazy"
          width={1920}
          height={1080}
          className="absolute inset-0 size-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-b from-night via-transparent via-30% to-night"
        />
        <h2 className="legible relative mx-auto w-full max-w-5xl px-5 pb-6 font-story text-5xl text-balance sm:px-10 sm:text-7xl">
          Life in the guild
        </h2>
      </div>
      <ol className="mx-auto flex max-w-5xl flex-col px-5 pt-6 pb-24 sm:px-10">
        {GUILD_LIFE.map(({ title, detail, isPlayable }) => (
          <li
            key={title}
            className="reveal grid gap-x-8 gap-y-2 border-t border-parchment/20 py-7 md:grid-cols-[17rem_1fr_9rem] md:items-baseline"
          >
            <h3 className="font-story text-2xl sm:text-3xl">{title}</h3>
            <p className="max-w-xl text-lg leading-relaxed text-parchment/95">{detail}</p>
            <p className={isPlayable ? "text-ember" : "text-parchment/75"}>
              {isPlayable ? "Playable now" : "Not built yet"}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

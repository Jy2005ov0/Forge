import { useState } from "react";
import { ChevronRight, Copy, HandHeart, Trash2, Users } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { decodeCard, encodeCard, myCard, type Buddy } from "../lib/buddies";
import { shareText } from "../lib/native";
import { actions, getState, todayKey, useStore } from "../lib/store";
import { PersonAvatar } from "./People";
import { Sheet, showToast } from "./ui";

const ago = (ms: number) => {
  const d = Math.floor(ms / 86400000);
  return d < 1 ? t("today") : d === 1 ? t("yesterday") : t("{n} days ago", { n: d });
};

/** Train › More tools: "Workout buddies". */
export function BuddiesRow() {
  useLanguage();
  const buddies = useStore((s) => s.buddies);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="row with-icon" onClick={() => setOpen(true)} data-testid="buddies-row">
        <div className="icon-tile" style={{ background: "var(--indigo)" }}>
          <Users size={17} />
        </div>
        <div className="row-main">
          <div className="row-title">{t("Workout buddies")}</div>
          <div className="row-sub">{buddies.length ? buddies.map((b) => b.card.name).join(", ") : t("Keep each other going")}</div>
        </div>
        <ChevronRight size={16} className="chev" />
      </button>
      <BuddiesSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function cheerText(b: Buddy, me: string) {
  const c = b.card;
  const line =
    c.weekStreak >= 2
      ? t("{name}, {n} weeks in a row of training. That's how it's done!", { name: c.name, n: c.weekStreak })
      : c.weekWorkouts
        ? t("{name}, {n} workouts this week. Keep it up!", { name: c.name, n: c.weekWorkouts })
        : t("{name}, let's train this week. I'm in if you are!", { name: c.name });
  return `💪 ${line}${me ? ` — ${me}` : ""}`;
}

export function BuddiesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useLanguage();
  const buddies = useStore((s) => s.buddies);
  const [code, setCode] = useState("");
  const me = useStore((s) => s.profile.name.trim().split(/\s+/)[0] ?? "");

  const shareMine = async () => {
    const s = getState();
    const card = myCard(s, actions.ensureBuddyId(), todayKey());
    const text = t("Add me as a workout buddy on Forge. Open Train › Workout buddies and paste this:") + `\n\n${encodeCard(card)}`;
    const how = await shareText(text, t("My Forge buddy code"));
    if (how === "copied") showToast(t("Buddy code copied. Paste it to your friend."));
  };
  const add = () => {
    const card = decodeCard(code);
    if (!card) return showToast(t("That isn't a Forge buddy code. Ask your friend to share theirs again."));
    if (card.id === getState().buddyId) return showToast(t("That's your own code."));
    const r = actions.saveBuddy(card);
    setCode("");
    showToast(r === "added" ? t("{name} added as a buddy", { name: card.name }) : r === "updated" ? t("{name} updated", { name: card.name }) : t("You already have a newer code from {name}.", { name: card.name }));
  };
  const cheer = async (b: Buddy) => {
    const how = await shareText(cheerText(b, me), t("Cheer {name}", { name: b.card.name }));
    if (how === "copied") showToast(t("Cheer copied. Paste it to {name}.", { name: b.card.name }));
  };

  return (
    <Sheet open={open} onClose={onClose} title={t("Workout buddies")}>
      <p className="footnote" style={{ marginTop: 0 }}>
        {t("Swap buddy codes with friends to see each other's streaks and workouts, and send a cheer. Share a new code whenever you want them to see your latest.")}
      </p>
      <button className="btn" onClick={() => void shareMine()} data-testid="share-buddy-code">
        <Copy size={17} /> {t("Share my buddy code")}
      </button>

      <div className="section-header">{t("Add a buddy")}</div>
      <div className="group" style={{ padding: 12 }}>
        <textarea className="text-input" rows={2} placeholder={t("Paste your friend's buddy code")} value={code} onChange={(e) => setCode(e.target.value)} aria-label={t("Buddy code")} data-testid="buddy-code" style={{ resize: "none", width: "100%" }} />
        <button className="btn secondary" style={{ marginTop: 10 }} disabled={!code.trim()} onClick={add} data-testid="add-buddy">
          {t("Add buddy")}
        </button>
      </div>

      {buddies.length > 0 && (
        <>
          <div className="section-header">{t("Your buddies")}</div>
          <div className="group" data-testid="buddy-list">
            {[...buddies]
              .sort((a, b) => b.card.weekWorkouts - a.card.weekWorkouts || b.card.weekStreak - a.card.weekStreak)
              .map((b) => (
                <div className="row with-icon" key={b.id}>
                  <PersonAvatar id={b.id} name={b.card.name} size={36} />
                  <div className="row-main">
                    <div className="row-title">
                      {b.card.name}
                      {b.card.weekStreak >= 2 && <span className="buddy-streak"> 🔥 {b.card.weekStreak}</span>}
                    </div>
                    <div className="row-sub" style={{ whiteSpace: "normal" }}>
                      {t("{n} workouts, {m} min this week", { n: b.card.weekWorkouts, m: b.card.weekMinutes })}
                      {b.card.last ? ` · ${t("last: {title}", { title: b.card.last.title })}` : ""} · {t("as of {when}", { when: ago(Date.now() - b.card.at) })}
                    </div>
                  </div>
                  <button className="icon-btn" aria-label={t("Cheer {name}", { name: b.card.name })} onClick={() => void cheer(b)}>
                    <HandHeart size={17} />
                  </button>
                  <button className="icon-btn" aria-label={t("Remove {name}", { name: b.card.name })} onClick={() => actions.removeBuddy(b.id)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
          </div>
          <p className="footnote">{t("Updated when {who} shares a new code with you.", { who: buddies.length === 1 ? buddies[0].card.name : t("a buddy") })}</p>
        </>
      )}
    </Sheet>
  );
}

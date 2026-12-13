import { useEffect, useRef, useState } from 'react';
import { Database, Phone, Radio, ShieldCheck, X } from 'lucide-react';
import { useFloodGuard } from '../context/FloodGuardContext';
import type { SupplyLevel } from '../types';

function formatSupplyLabel(level: SupplyLevel): string {
  if (level === 'critical') return 'Running Low';
  if (level === 'low') return 'Low';
  return 'Adequate';
}

export function OfflineDirectoryModal() {
  const {
    isOfflineModalOpen,
    offlineModalSection,
    setIsOfflineModalOpen,
    offlineCache,
  } = useFloodGuard();
  const [onlyOpenWithBeds, setOnlyOpenWithBeds] = useState(false);

  const sheltersSectionRef = useRef<HTMLElement | null>(null);
  const contactsSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOfflineModalOpen) return;
    const target =
      offlineModalSection === 'contacts'
        ? contactsSectionRef.current
        : sheltersSectionRef.current;
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [isOfflineModalOpen, offlineModalSection]);

  if (!isOfflineModalOpen) return null;

  const shelters = offlineCache.shelters.filter((s) =>
    onlyOpenWithBeds ? s.status === 'open' && s.totalBeds - s.occupiedBeds > 0 : true,
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Available Relief Centres and Emergency Contacts"
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-fg-chocolate/75 p-3 sm:p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-fg-border bg-fg-ivory shadow-2xl">
        <div className="flex items-center justify-between border-b border-fg-chocolate bg-fg-espresso px-4 py-3.5 text-fg-ivory sm:px-5">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 shrink-0 text-fg-caramel" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-fg-ivory">
                Hubballi Relief Centres &amp; Emergency Contacts
              </h2>
              <p className="text-xs text-fg-sand">
                Saved on this device at {new Date(offlineCache.cachedAt).toLocaleString()} &bull;
                SIMULATED DATA
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsOfflineModalOpen(false)}
            className="rounded-lg p-2 text-fg-sand hover:bg-fg-coffee hover:text-fg-ivory"
            aria-label="Close saved directory"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto bg-fg-cream p-4 sm:p-5">
          <div className="rounded-lg border border-fg-sand bg-fg-beige px-3.5 py-2.5 text-xs sm:text-sm text-fg-espresso">
            <strong>Works Offline:</strong> Relief centre capacities, supplies, emergency phone
            numbers, Hubballi roads ({offlineCache.roadGraph.nodes.length} junctions /{' '}
            {offlineCache.roadGraph.edges.length} roads), and danger reports (
            {offlineCache.hazards.length}) are saved in your browser so you can open them without
            mobile data. Street map tiles need internet unless already cached.
          </div>

          {/* Relief Centres */}
          <section ref={sheltersSectionRef}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm sm:text-base font-bold text-fg-chocolate">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Available Relief Centres ({shelters.length})</span>
              </h3>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs sm:text-sm text-fg-espresso">
                <input
                  type="checkbox"
                  checked={onlyOpenWithBeds}
                  onChange={(e) => setOnlyOpenWithBeds(e.target.checked)}
                  className="h-4 w-4 rounded border-fg-border bg-fg-ivory accent-fg-coffee"
                />
                <span>Show only OPEN centres with free beds</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {shelters.map((s) => {
                const free = Math.max(0, s.totalBeds - s.occupiedBeds);
                return (
                  <div
                    key={s.id}
                    className="rounded-xl border border-fg-border bg-fg-ivory p-3.5 text-xs sm:text-sm shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-fg-chocolate">{s.name}</div>
                        <div className="text-xs text-fg-warm-grey">{s.address}</div>
                      </div>
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-bold uppercase ${
                          s.status === 'open' && free > 0
                            ? 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300'
                            : s.status === 'full' || free === 0
                              ? 'bg-orange-100 text-orange-800 ring-1 ring-orange-300'
                              : 'bg-stone-200 text-stone-700 ring-1 ring-stone-300'
                        }`}
                      >
                        {s.status}
                      </span>
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-lg bg-fg-beige px-2.5 py-1.5">
                        <div className="text-[11px] text-fg-warm-grey">Free Beds</div>
                        <strong className="text-fg-chocolate">
                          {free}/{s.totalBeds}
                        </strong>
                      </div>
                      <div className="rounded-lg bg-fg-beige px-2.5 py-1.5">
                        <div className="text-[11px] text-fg-warm-grey">Food</div>
                        <strong className="text-fg-chocolate">{s.foodSupplyUnits}</strong>
                        <div className="text-[10px] text-fg-warm-grey">
                          {formatSupplyLabel(s.foodStatus)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-fg-beige px-2.5 py-1.5">
                        <div className="text-[11px] text-fg-warm-grey">Medical</div>
                        <strong className="text-fg-chocolate">{s.medicalKits}</strong>
                        <div className="text-[10px] text-fg-warm-grey">
                          {formatSupplyLabel(s.medicalStatus)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-xs text-fg-warm-grey">
                      <span>Phone: {s.contactPhone}</span>
                      <span>Updated: {new Date(s.updatedAt).toLocaleTimeString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Emergency Contacts */}
          <section ref={contactsSectionRef}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm sm:text-base font-bold text-fg-chocolate">
                <Phone className="h-4 w-4 text-red-600" />
                <span>Emergency Contacts (Simulated Demo Data)</span>
              </h3>
              <span className="rounded bg-orange-100 px-2 py-0.5 text-[11px] font-bold uppercase text-orange-800 ring-1 ring-orange-300">
                Fictional Numbers — Demo Only
              </span>
            </div>
            <div className="mb-3 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs text-orange-900">
              <strong>Important:</strong> The contacts below are simulated demonstration entries and
              are not active phone numbers. In a real emergency in Hubballi / India, dial{' '}
              <strong>112</strong> (National Emergency), <strong>108</strong> (Ambulance), or{' '}
              <strong>1077</strong> (District Disaster Control).
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {offlineCache.emergencyContacts.map((contact) => (
                <div
                  key={contact.id}
                  className="rounded-xl border border-fg-border bg-fg-ivory p-3.5 text-xs sm:text-sm shadow-sm"
                >
                  <div className="font-bold text-fg-chocolate">{contact.agency}</div>
                  <div className="text-xs text-fg-warm-grey">{contact.role}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1 font-bold text-orange-700">
                      <Phone className="h-3.5 w-3.5" /> {contact.phone}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-fg-coffee">
                      <Radio className="h-3.5 w-3.5" /> {contact.radioChannel}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

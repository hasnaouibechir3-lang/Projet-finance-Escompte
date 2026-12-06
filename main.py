# Moteur de calcul financier — Escompte Finance Lab — version finale
# Ce fichier est chargé dans le navigateur et exécuté par Pyodide.
# Il s'agit bien de Python ; aucun serveur Flask n'est requis.

import json
from datetime import date

def calculate(payload_json):
    payload = json.loads(payload_json)
    remise = date.fromisoformat(payload["discount_date"])
    t_escompte = float(payload.get("discount_rate", 0))
    t_temps = float(payload.get("time_rate", 0))
    t_proportionnel = float(payload.get("proportional_rate", 0))
    tva_rate = float(payload.get("vat_rate", 0))
    jours_banque_defaut = int(payload.get("bank_days", 0))

    if min(t_escompte, t_temps, t_proportionnel, tva_rate) < 0 or jours_banque_defaut < 0:
        raise ValueError("Les taux et les jours de banque doivent être positifs ou nuls.")

    rows = []
    total_nominal = total_escompte = total_temps = 0.0
    total_proportionnel = total_fixe = total_tva = 0.0
    somme_nominal_duree = somme_nominal_jours = 0.0
    somme_net_ht_duree = somme_net_ht_jours = 0.0

    for i, effet in enumerate(payload.get("effects", []), start=1):
        try:
            echeance = date.fromisoformat(effet["maturity"])
            nominal = float(effet["nominal"])
        except (KeyError, ValueError, TypeError):
            raise ValueError(f"Effet {i} : vérifiez la date d'échéance et la valeur nominale.")
        jours_banque = int(effet["bank_days"]) if str(effet.get("bank_days", "")).strip() else jours_banque_defaut
        fixe = float(effet.get("fixed_fee") or 0)
        if nominal <= 0:
            raise ValueError(f"Effet {i} : la valeur nominale doit être supérieure à zéro.")
        if jours_banque < 0 or fixe < 0:
            raise ValueError(f"Effet {i} : les jours de banque et frais fixes ne peuvent pas être négatifs.")

        jours = (echeance - remise).days
        if jours < 0:
            raise ValueError(f"Effet {i} : l'échéance ne peut pas être antérieure à la date de remise.")
        duree = jours + jours_banque

        escompte = nominal * t_escompte * duree / 36000
        commission_temps = nominal * t_temps * duree / 36000
        commission_prop = nominal * t_proportionnel / 100
        tva = fixe * tva_rate / 100
        commissions = commission_temps + commission_prop + fixe
        agios = escompte + commissions + tva
        net_effet = nominal - agios

        rows.append({
            "number": i,
            "reference": effet.get("reference") or f"Effet {i}",
            "debtor": effet.get("debtor") or "—",
            "maturity": echeance.strftime("%d/%m/%Y"),
            "nominal": round(nominal, 3),
            "days": jours,
            "bank_days": jours_banque,
            "duration": duree,
            "discount": round(escompte, 3),
            "time_commission": round(commission_temps, 3),
            "proportional_commission": round(commission_prop, 3),
            "fixed_fee": round(fixe, 3),
            "vat": round(tva, 3),
            "agios": round(agios, 3),
            "net": round(net_effet, 3)
        })
        total_nominal += nominal
        total_escompte += escompte
        total_temps += commission_temps
        total_proportionnel += commission_prop
        total_fixe += fixe
        total_tva += tva
        somme_nominal_duree += nominal * duree
        somme_nominal_jours += nominal * jours
        net_ht_effet = nominal - (agios - tva)
        somme_net_ht_duree += net_ht_effet * duree
        somme_net_ht_jours += net_ht_effet * jours

    if not rows:
        raise ValueError("Ajoutez au moins un effet au bordereau.")

    agios_total = total_escompte + total_temps + total_proportionnel + total_fixe + total_tva
    net_total = total_nominal - agios_total
    duree_moyenne = somme_nominal_duree / total_nominal if total_nominal else 0
    taux_reel = agios_total * 36500 / (net_total * duree_moyenne) if net_total > 0 and duree_moyenne > 0 else None
    # Taux réel HT (TVA récupérable), formule du TD : Σ agios HT × 365 / Σ (net HT de chaque effet × durée)
    agios_ht = agios_total - total_tva
    def taux_ht(s):
        return round(agios_ht * 36500 / s, 3) if s > 0 else None
    return json.dumps({
        "rows": rows,
        "total_nominal": round(total_nominal, 3),
        "total_discount": round(total_escompte, 3),
        "total_time": round(total_temps, 3),
        "total_proportional": round(total_proportionnel, 3),
        "total_fixed": round(total_fixe, 3),
        "vat": round(total_tva, 3),
        "agios": round(agios_total, 3),
        "net": round(net_total, 3),
        "average_duration": round(duree_moyenne, 2),
        "real_rate": round(taux_reel, 3) if taux_reel is not None else None,
        "real_rate_ht": taux_ht(somme_net_ht_duree),
        "real_rate_ht_days": taux_ht(somme_net_ht_jours)
    }, ensure_ascii=False)

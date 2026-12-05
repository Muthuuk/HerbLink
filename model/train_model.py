"""
train_model.py - fits and checks the HerbLink explainable risk model.

What it does (in plain English):
  1. Makes a synthetic (made-up) training set whose true pattern matches the
     illustrative weights used in js/model.js, OR loads your own CSV file.
  2. Fits a logistic-regression model (a simple, explainable model where each
     input has one weight that can be shown as a bar).
  3. Checks it on data it has not seen: AUROC (how well it ranks people),
     Brier score (how close the probabilities are) and a calibration table.
  4. Saves the learned weights to model/output/weights.json so they can be
     pasted into js/model.js after review by the clinical safety officer.

Run:   python model/train_model.py              (synthetic data)
       python model/train_model.py --csv my.csv (your own data; columns = feature ids + "outcome")

Synthetic data is for demonstrating the method only. Real use needs consented,
local data, a data protection impact assessment and clinical safety sign-off.
"""
import argparse
import json
import os

import numpy as np

try:
    import pandas as pd
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import brier_score_loss, roc_auc_score
    from sklearn.model_selection import train_test_split
except ImportError as exc:  # pragma: no cover
    raise SystemExit("Please run: pip install -r requirements.txt") from exc

# Feature definitions: id, plain-English label, illustrative weight, reference value,
# and how to simulate it (("binary", prevalence) or ("int", low, high)).
FEATURES = [
    {"id": "induce", "label": "Herb speeds up clearance", "w": 1.1, "ref": 0, "sim": ("binary", 0.15)},
    {"id": "substrate", "label": "Drug cleared by CYP3A4/P-gp", "w": 0.85, "ref": 0, "sim": ("binary", 0.25)},
    {"id": "inhibit", "label": "Herb blocks clearing enzyme", "w": 0.9, "ref": 0, "sim": ("binary", 0.08)},
    {"id": "nti", "label": "Narrow therapeutic index", "w": 0.95, "ref": 0, "sim": ("binary", 0.15)},
    {"id": "bleeding", "label": "Both affect bleeding", "w": 0.9, "ref": 0, "sim": ("binary", 0.15)},
    {"id": "serotonin", "label": "Both raise serotonin", "w": 1.0, "ref": 0, "sim": ("binary", 0.05)},
    {"id": "sedation", "label": "Both cause drowsiness", "w": 0.7, "ref": 0, "sim": ("binary", 0.1)},
    # These five were already used in js/model.js but missing here (fixed in v1.1.0).
    {"id": "glucose", "label": "Both lower blood sugar", "w": 0.6, "ref": 0, "sim": ("binary", 0.08)},
    {"id": "potassium", "label": "Herb lowers potassium; drug potassium-sensitive", "w": 0.85, "ref": 0, "sim": ("binary", 0.05)},
    {"id": "liver", "label": "Both can strain the liver", "w": 0.65, "ref": 0, "sim": ("binary", 0.08)},
    {"id": "immune", "label": "Herb may stimulate the immune system", "w": 0.5, "ref": 0, "sim": ("binary", 0.06)},
    {"id": "thyroid", "label": "Herb affects thyroid hormone", "w": 0.5, "ref": 0, "sim": ("binary", 0.06)},
    # Supplement mechanisms (v1.1.0).
    {"id": "absorb", "label": "Mineral sticks to the medicine in the gut", "w": 0.5, "ref": 0, "sim": ("binary", 0.1)},
    {"id": "vitK", "label": "Vitamin K works against warfarin", "w": 1.0, "ref": 0, "sim": ("binary", 0.05)},
    {"id": "potassiumUp", "label": "Both raise potassium", "w": 1.0, "ref": 0, "sim": ("binary", 0.05)},
    {"id": "statinDouble", "label": "Contains a statin-like chemical", "w": 1.0, "ref": 0, "sim": ("binary", 0.05)},
    {"id": "calciumUp", "label": "Both can raise calcium", "w": 0.6, "ref": 0, "sim": ("binary", 0.06)},
    {"id": "documented", "label": "Documented reports", "w": 0.7, "ref": 0, "sim": ("binary", 0.2)},
    {"id": "lowDose", "label": "Low daily dose", "w": -0.45, "ref": 0, "sim": ("binary", 0.4)},
    {"id": "shortUse", "label": "Short planned use", "w": -0.3, "ref": 0, "sim": ("binary", 0.3)},
]
B0 = -2.0
SEED = 2027


def simulate(n=5000, seed=SEED):
    """Create a made-up cohort whose true log-odds follow the illustrative weights."""
    rng = np.random.default_rng(seed)
    cols = {}
    for f in FEATURES:
        kind = f["sim"][0]
        if kind == "binary":
            cols[f["id"]] = rng.binomial(1, f["sim"][1], n)
        else:
            cols[f["id"]] = rng.integers(f["sim"][1], f["sim"][2] + 1, n)
    df = pd.DataFrame(cols)
    logit = B0 + sum(f["w"] * (df[f["id"]] - f["ref"]) for f in FEATURES)
    p = 1 / (1 + np.exp(-logit))
    df["outcome"] = rng.binomial(1, p)
    return df


def fit(df):
    ids = [f["id"] for f in FEATURES]
    X = df[ids].astype(float).values - np.array([f["ref"] for f in FEATURES])
    y = df["outcome"].values
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.3, random_state=SEED, stratify=y)
    model = LogisticRegression(C=10.0, max_iter=2000)
    model.fit(Xtr, ytr)
    prob = model.predict_proba(Xte)[:, 1]
    bins = np.clip((prob * 5).astype(int), 0, 4)
    calib = [
        {"band": f"{b*20}-{b*20+20}%", "n": int((bins == b).sum()),
          "predicted": float(prob[bins == b].mean()) if (bins == b).any() else None,
          "observed": float(yte[bins == b].mean()) if (bins == b).any() else None}
        for b in range(5)
    ]
    return {
        "auroc": float(roc_auc_score(yte, prob)),
        "brier": float(brier_score_loss(yte, prob)),
        "intercept": float(model.intercept_[0]),
        "weights": {f["id"]: float(w) for f, w in zip(FEATURES, model.coef_[0])},
        "illustrative": {f["id"]: f["w"] for f in FEATURES},
        "calibration": calib,
        "n_train": int(len(ytr)), "n_test": int(len(yte)), "outcome_rate": float(y.mean()),
    }


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--csv", help="your own data file (columns = feature ids + outcome)")
    ap.add_argument("--n", type=int, default=5000, help="synthetic cohort size")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "output"))
    a = ap.parse_args(argv)
    df = pd.read_csv(a.csv) if a.csv else simulate(a.n)
    res = fit(df)
    os.makedirs(a.out, exist_ok=True)
    with open(os.path.join(a.out, "weights.json"), "w") as fh:
        json.dump(res, fh, indent=2)
    print(f"HerbLink model check  (train {res['n_train']}, test {res['n_test']}, outcome rate {res['outcome_rate']:.2f})")
    print(f"  AUROC  {res['auroc']:.3f}   (0.5 = coin toss, 1.0 = perfect ranking)")
    print(f"  Brier  {res['brier']:.3f}   (lower is better)")
    print(f"  {'feature':<14}{'illustrative':>14}{'learned':>10}")
    for f in FEATURES:
        print(f"  {f['id']:<14}{f['w']:>14.2f}{res['weights'][f['id']]:>10.2f}")
    print("  calibration:", ", ".join(f"{c['band']}: pred {c['predicted']:.2f} / obs {c['observed']:.2f}" for c in res["calibration"] if c["n"]))
    return res


if __name__ == "__main__":
    main()

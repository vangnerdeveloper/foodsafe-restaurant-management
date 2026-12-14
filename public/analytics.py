import sys
import re
import numpy as np
import pandas as pd

# Usage: python analytics.py reviews.csv
path = sys.argv[1] if len(sys.argv) > 1 else "reviews.csv"
df = pd.read_csv(path)

required = {"rating", "review"}
missing = required - set(df.columns)
if missing:
    raise SystemExit(f"CSV is missing required columns: {', '.join(sorted(missing))}")

df["rating"] = pd.to_numeric(df["rating"], errors="coerce")
df = df.dropna(subset=["rating", "review"])
df["rating"] = df["rating"].clip(1, 5)
df["review"] = df["review"].astype(str)
ratings = df["rating"].to_numpy(dtype=float)

print("\nFOODSAFE CUSTOMER REVIEW ANALYSIS")
print("=" * 42)
print(f"Reviews analysed: {len(df)}")
print(f"Mean rating: {np.mean(ratings):.2f}")
print(f"Median rating: {np.median(ratings):.2f}")
print(f"Rating standard deviation: {np.std(ratings):.2f}")
print(f"Positive share (4–5): {(ratings >= 4).mean() * 100:.1f}%")

print("\nRATING DISTRIBUTION")
print(df["rating"].value_counts().sort_index(ascending=False).to_string())

# Simple, explainable keyword extraction; extend the list for the restaurant.
terms = ["paneer", "biryani", "pasta", "soup", "service", "fresh",
         "taste", "price", "wait", "staff", "ambience", "portion", "clean"]
text = df["review"].str.lower()
counts = {term: int(text.str.count(r"\b" + re.escape(term) + r"\b").sum())
          for term in terms}
counts = {term: count for term, count in counts.items() if count}
print("\nFREQUENTLY MENTIONED TERMS")
for term, count in sorted(counts.items(), key=lambda item: item[1], reverse=True):
    print(f"{term:14s} {count}")

# Optional restaurant-wise comparison when the exported CSV has this column.
if "restaurant" in df.columns:
    print("\nRESTAURANT-WISE SUMMARY")
    print(df.groupby("restaurant")["rating"].agg(["count", "mean", "median"]).round(2))

# Optional time trend when the exported CSV has a date column.
if "date" in df.columns:
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    trend = df.dropna(subset=["date"]).set_index("date").resample("W")["rating"].mean()
    print("\nWEEKLY AVERAGE RATING")
    print(trend.round(2).to_string())

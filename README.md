# Complaint Triage

A prototype that sends bank complaints to the right desk, flags risk, and knows when to ask a person. Tested on 6,689 real public complaints. It costs nothing to run.

**[Try the live demo](https://ssefval-hue.github.io/bank-complaint-triage/)**

![Triage screen](docs/triage.jpg)

## Results

Measured once on July 2026 complaints. The model learned only from May 1 to June 15, and settings were chosen on June 16 to 30.

| | |
|---|---|
| Right desk | **84.3%** (margin 0.9 points) |
| Simple keyword rules, same complaints | 67.0% |
| Routed without review | 77.5% of complaints, 90.0% of those to the right desk |
| Sent to a person | 22.5% |

**The goal was 85%, so it narrowly missed.** Its weak spot is Payments & Transfers, where it finds 61%.

![Test results](docs/results.jpg)

## How it works

1. **A small text model** picks one of four product desks and reports its certainty.
2. **Written rules** look for nine kinds of risk and show the customer's exact words.
3. **Some cases always go to a person:** serious flags, short or non-English text, low certainty, and text that tries to instruct the system.
4. **A 56-day clock** and a fixed-wording draft reply follow Canadian complaint rules. Replies never promise money and are never sent automatically.

Everything runs in the browser, so complaint text stays on the device.

## What I changed along the way

The first version used seven desks, including Fraud and Hardship, and scored 72% on practice data. The errors showed why: customers often file fraud under "managing an account". One label was answering two questions, *which product* and *what happened*. I split them, so the model picks the product and rules bring in the specialist team. Practice accuracy rose to 84%. This was decided before opening the July test.

## Limits

- "Right" means matching the product the customer chose, which is sometimes wrong.
- **Risk flags are not scored yet.** They look for set phrases and will miss some cases.
- The data is American and comes from people who filed public complaints.
- The checks for non-English text and hidden instructions were added after the July test, and "power of sale" was added to the risk rules. None of these change the desk the model picks.
- The bank is fictional and the example complaints are made up.

## Run it

Double-click `START HERE - Windows.bat`, or:

```
python -m http.server 8766 --directory web
```

To rebuild the model, download the May, June and July 2026 files from the [CFPB narratives archive](https://www.consumerfinance.gov/foia-requests/foia-electronic-reading-room/cfpb-consumer-complaint-database-narratives-archive/), then:

```
pip install -r requirements.txt
python scripts/build_banking.py <the three zip files>
python scripts/train.py data/banking_complaints.jsonl --final
python tests/test_rules.py
```

| Folder | Contents |
|---|---|
| `web/` | The demo, the model and the rulebook (`rules.json`) |
| `scripts/` | Data preparation, training, scoring |
| `tests/` | Rule tests, and a check that browser and Python agree |
| `label/` | A page for labelling complaints by hand. Run `scripts/make_label_set.py` first; the complaint text is not stored here |
| `results/` | Test results and one row per July complaint, for Power BI |

Built with Claude Code by Youssef Daghache. Python, scikit-learn, JavaScript. No paid services.

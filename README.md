# Complaint Triage

A prototype that sends bank complaints to the right desk, flags risk, and knows when to ask a person. Tested on 6,689 real public complaints. It costs nothing to run.

**[Try the live demo](https://youssefdaghache.github.io/bank-complaint-triage/)**

![Triage screen](docs/triage.jpg)

## Results

Measured once on July 2026 complaints. The model learned only from May 1 to June 15, and settings were chosen on June 16 to 30.

| | |
|---|---|
| Right desk | **84.3%** (margin 0.9 points) |
| Simple keyword rules, same complaints | 67.0% |
| Routed without review | 71.9% of complaints, 89.5% of those to the right desk |
| Sent to a person | 28.1% |
| Serious cases sent to a person | **24 of 26** (92%), from a separate check of 60 July complaints |

**The goals were 85% for the right desk and 95% for serious cases, so it narrowly missed both.** Its weak spot is Payments & Transfers, where it finds 61%.

![Test results](docs/results.jpg)

## How it works

1. **A small text model** picks one of four product desks and reports its certainty.
2. **Written rules** look for nine kinds of risk and show the customer's exact words.
3. **Some cases always go to a person:** serious flags, short or non-English text, low certainty, and text that tries to instruct the system.
4. **A 56-day clock** and a fixed-wording draft reply follow Canadian complaint rules. Replies never promise money and are never sent automatically.

5. **A case queue** lets staff confirm the desk, assign a name, add notes, record the outcome and see the history. It can import and export CSV files, and a dashboard shows the open work.

![Complaint queue](docs/queue.jpg)

Everything runs in the browser, so complaint text stays on the device.

## What I changed along the way

The first version used seven desks, including Fraud and Hardship, and scored 72% on practice data. The errors showed why: customers often file fraud under "managing an account". One label was answering two questions, *which product* and *what happened*. I split them, so the model picks the product and rules bring in the specialist team. Practice accuracy rose to 84%. This was decided before opening the July test.

**Then I checked the risk rules.** Claude, the AI used to build this, read 45 June complaints without seeing what the rules had found. The rules had sent only 9 of the 19 serious ones to a person. After widening them, I locked them and repeated the exercise once on 60 July complaints: 24 of 26. The change also raised the share sent to a person from 22.5% to 28.1%. Desk accuracy did not change.

## Limits

- "Right" means matching the product the customer chose, which is sometimes wrong.
- **The risk check is small, and a person has not confirmed it.** An AI made the judgments, and the 60 complaints were picked because they looked risky. With 26 serious cases, the true rate could be roughly 76% to 98%.
- **Two flags are weak.** The rules caught 8 of 19 cases of financial hardship and 2 of 7 of blocked access to money. These flags raise the priority but do not decide whether a person looks.
- **French is basic and untested on real complaints.** It uses key words, and every French complaint goes to a person.
- **It is a single-user prototype.** Cases are saved in one browser. A bank would need a shared database, sign-in and access control.
- The data is American and comes from people who filed public complaints.
- The checks for non-English text and hidden instructions were added after the July desk test, and the risk rules were widened after it using June complaints. None of these change the desk the model picks.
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
python scripts/score_risks.py data/banking_complaints.jsonl results/risk_review_july.json
python tests/test_rules.py
```

| Folder | Contents |
|---|---|
| `web/` | The demo, the model and the rulebook (`rules.json`) |
| `scripts/` | Data preparation, training, scoring |
| `tests/` | Rule tests, and a check that browser and Python agree |
| `label/` | A page for labelling complaints by hand. Run `scripts/make_label_set.py` first; the complaint text is not stored here |
| `results/` | Test results, the two risk reviews and one row per July complaint, for Power BI |

Built with Claude Code by Youssef Daghache. Python, scikit-learn, JavaScript. No paid services.

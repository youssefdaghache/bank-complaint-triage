import sys, unittest, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'scripts'))
from common import *
ids = lambda t: {k for k, _ in find_risks(t)}
class Rules(unittest.TestCase):
    def check(self, risk, yes, no):
        for t in yes: self.assertIn(risk, ids(t), t)
        for t in no: self.assertNotIn(risk, ids(t), t)
    def test_safety(self): self.check('safety', ['Some days I want to end my life.', 'I feel suicidal over this debt', 'he threatened to hurt me'], ['I bought a suicide cord adapter', 'this is killing my credit'])
    def test_discrimination(self): self.check('discrimination', ['I was refused because of my accent', 'This is racial bias'], ['refused because of my credit score'])
    def test_legal(self): self.check('legal', ['I will sue', 'my lawyer will call', 'I am going to the ombudsman'], ['please issue a refund', 'the issue continues', 'I hold power of attorney for her'])
    def test_home(self): self.check('home', ['the foreclosure sale is Friday', "We're facing eviction", 'I will lose my home'], ['I sold my home last year', 'please report this correctly'])
    def test_vulnerable(self): self.check('vulnerable', ['I am a disabled veteran', 'my elderly mother', 'My husband passed away'], ['the bank disabled my online access'])
    def test_fraud(self): self.check('fraud', ['I did not authorize this', 'money was stolen', 'taken without my permission'], ['I called the fraud department about my address'])
    def test_privacy(self): self.check('privacy', ['they shared my personal information with my ex'], ['a data breach at a store'])
    def test_access(self): self.check('access', ['my account was suddenly locked', 'they froze my account'], ['I opened my account in May'])
    def test_curly_quotes(self): self.assertIn('hardship', ids('I can\u2019t afford groceries'))
    def test_labels(self):
        self.assertEqual(team_label('Prepaid card', '', ''), 'cards'); self.assertEqual(team_label('Student loan', '', ''), 'lending'); self.assertIsNone(team_label('Debt collection', '', ''))
    def test_tokens(self): self.assertEqual(tokens('XXXX charged {$25.00} twice'), ['charged', 'twice', 'charged twice'])
if __name__ == '__main__': unittest.main()

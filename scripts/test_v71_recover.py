import unittest
import requests
from v71_recover import eligible,recoverable_error,report
class Tests(unittest.TestCase):
    def test_network_only(self):
        for e in ("ConnectTimeout","ConnectionError","ReadTimeout","Timeout"):
            self.assertTrue(eligible({"status":"error","error_type":e}))
        for e in ("SSLError","ValueError","RuntimeError"):
            self.assertFalse(eligible({"status":"error","error_type":e}))
        self.assertFalse(eligible({"status":"processed","error_type":"ConnectTimeout"}))
        self.assertFalse(recoverable_error(requests.exceptions.SSLError("test")))
        self.assertTrue(recoverable_error(requests.exceptions.ConnectTimeout("test")))
    def test_coverage_gate(self):
        def row(i):
            return {"status":"processed","sha256":str(i),"category":"bottom","hybrid":{"width":"regular"},"v71":{"width":"regular","leg":{"shape":"straight"}}}
        self.assertFalse(report([row(i) for i in range(449)])["coverage_gate"])
        self.assertTrue(report([row(i) for i in range(450)])["coverage_gate"])
        with self.assertRaises(AssertionError):report([row(1),row(1)])
if __name__=="__main__":unittest.main()

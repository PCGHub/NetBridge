import unittest
from model import Inputs
class Test(unittest.TestCase):
 def test_base(self): self.assertEqual(Inputs(1000,infra=50000).calculate()['contribution'], -35500)
 def test_zero(self): self.assertEqual(Inputs(0).calculate()['contribution'],-20000)
 def test_two_devices(self): self.assertEqual(Inputs(1000).calculate()['data'],2*Inputs(1000,sponsored_devices=1).calculate()['data'])
 def test_invalid(self):
  with self.assertRaises(ValueError): Inputs(100,conversion=2).calculate()
 def test_waste(self): self.assertGreater(Inputs(1000,waste=2).calculate()['data'],Inputs(1000).calculate()['data'])
 def test_fee(self): self.assertEqual(Inputs(1000).calculate()['fees'],3000)
if __name__=='__main__': unittest.main()

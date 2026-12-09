"""Phase 10 bundle projections and retained legacy linear comparison."""
import json
from pathlib import Path
import subprocess
from dataclasses import dataclass
@dataclass(frozen=True)
class Inputs:
    registered:int
    conversion:float=.1
    price:int=1000
    minutes:int=100
    mb_per_min:float=.66
    cost_per_mb:float=5
    sponsored_devices:int=2
    waste:float=1.25
    fee:float=.03
    infra:int=20000
    def calculate(self):
        if self.registered<0 or not 0<=self.conversion<=1 or not 0<=self.fee<=1 or self.sponsored_devices not in (1,2) or min(self.price,self.minutes,self.mb_per_min,self.cost_per_mb,self.infra)<0 or self.waste<1: raise ValueError('invalid assumptions')
        paying=int(self.registered*self.conversion)
        revenue=paying*self.price
        data=paying*self.minutes*self.mb_per_min*self.cost_per_mb*self.sponsored_devices*self.waste
        fees=revenue*self.fee
        return dict(paying=paying,revenue=revenue,data=data,fees=fees,infra=self.infra,contribution=revenue-data-fees-self.infra)
def commercial_projection():
    """Run the same default model used by the dashboard (Node.js 24)."""
    root = Path(__file__).resolve().parents[2]
    source = """
        import { populations, project, defaults, defaultTiers } from './apps/web/app/admin/commercial/model.ts';
        console.log(JSON.stringify(populations.map((n,i) => ({registered:n,...project(n,defaults,defaultTiers[i])}))));
    """
    return json.loads(subprocess.check_output(
        ["node", "--input-type=module", "--eval", source], cwd=root, text=True
    ))

if __name__ == '__main__':
    print(json.dumps(commercial_projection(), indent=2))

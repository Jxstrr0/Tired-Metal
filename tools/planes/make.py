"""Makes every plane part and packs them into models/planes.bin.gz, jets.bin.gz and later.bin.gz. Takes about ten seconds.

Needs Python with Blender as a module:  pip install bpy numpy scipy scikit-image
  python tools/planes/make.py
"""
import json
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)


def run(job):
    module, function, *args = job
    return getattr(__import__(module), function)(*args)


if __name__ == '__main__':
    import jets
    import kit
    import props

    shapes = json.loads(subprocess.run(['node', os.path.join(HERE, 'shapes.mjs')], check=True, capture_output=True).stdout)
    jobs = [('nose', 'make', shape, deck) for deck, shape in shapes['noses'].items()]
    jobs += [('props', 'cowl', name) for name in props.COWLS]
    jobs += [('props', 'blades'), ('gear', 'make'), ('wing', 'make'), ('pods', 'make'), ('later', 'open_fan'), ('later', 'small')]
    jobs += [('jets', 'engine', name) for name in jets.JETS]
    parts, about = {}, {}
    with ProcessPoolExecutor() as pool:
        for made, facts in pool.map(run, jobs):
            parts.update(made)
            about.update(facts)
    os.makedirs(os.path.join(ROOT, 'models'), exist_ok=True)
    # Jets have a file of their own, because nobody can build one in the first years.
    jet = {name for name in parts if name.split('_')[-1] in jets.JETS or name.split('_')[0] == 'jet'}
    # And so do the years after oil.
    new = {*jets.LATER, *props.LATER, 'later', 'open', 'sail', 'solo', '5', '7'}
    later = {name for name in parts if new & set(name.split('_'))}
    for file, some in (('planes', parts.keys() - jet - later), ('jets', jet - later), ('later', later)):
        kit.save(os.path.join(ROOT, 'models', file + '.bin.gz'), {name: parts[name] for name in parts if name in some}, about)

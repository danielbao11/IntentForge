# Replaying the published research trees

The workshop study froze source and data by Git object ID before collection. A Git commit covers the author metadata, parent and tree. The public research branch uses a GitHub no-reply identity. Thirteen commits therefore have new identifiers. The files in each of their trees are byte-identical to the corresponding study-era tree. The original trial ledgers, manifest hashes and scores retain the values recorded at collection.

Clone the public research branch with its ancestry. Node 24 and Python 3 run these examples without credentials or model access.

```sh
git clone --single-branch --no-tags --branch research/verified-workshop https://github.com/danielbao11/IntentForge.git
cd IntentForge
python3 -B eval/publication/with-sources.py --check
python3 -B eval/publication/with-sources.py node eval/interpreter-transfer-840/replay.mjs
```

Each row of [the source map](source-trees.json) names a public commit and its original Git tree ID, in parent order. A `recorded` value identifies an earlier source reference used by the study. The adapter checks every tree and parent using Git's underlying objects before it runs a replay. It creates temporary refs in a unique local namespace. Only the child command uses that namespace to resolve recorded identifiers to their public commits. Ordinary Git commands use the normal history. The adapter removes its refs on exit. Run it in a writable clone.

| Study checkpoint | Public commit | Git tree |
| --- | --- | --- |
| 840 inputs, labels and methods | `14d8d78cc22d9ca075635a15e0ca9273e45e7681` | `a90c436431d6522ed882b0649a7be442362214f1` |
| Candidate runtime | `6916ec9ec212e3637426051c9f659b55ec5c8336` | `0d13639d96e13b2fbf79f863c6173156571e3006` |
| Locked arm identities | `67eefcc708eef4ee2c541351e1bcda6a84d02de6` | `c529bb40f24995803b0a7b3bfef2c4f34e9bc788` |

To inspect the candidate yourself, print its Git tree, then hash the exact interpreter bytes and compare the digest to `interpreterFiles.candidate["server/ai.ts"]` in the locked identity. The source-lock check also walks imports for both arms and compares the original 23 preregistration files. [Locked identity](../interpreter-transfer-840/identity.json)

```sh
git --no-replace-objects rev-parse '6916ec9ec212e3637426051c9f659b55ec5c8336^{tree}'
git --no-replace-objects show 6916ec9ec212e3637426051c9f659b55ec5c8336:server/ai.ts | python3 -c 'import hashlib,sys; print(hashlib.sha256(sys.stdin.buffer.read()).hexdigest())'
python3 -B eval/interpreter-transfer-840/verify-lock.py
```

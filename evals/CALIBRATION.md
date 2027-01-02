# Eval Calibration

Run `npm run eval -- --calibrate` to get judge verdicts for each case. Fill in the "Judge Verdict" column, then fill in "My Hand Grade" yourself. Adjust the judge prompt in `evals/rubric.ts` until they agree.

---

## Case 1 — ask_followup

```history
USER: I want to find the two numbers that add up to the target.
ASSISTANT: What data structure would let you check for a value in O(1)?
USER: I'm not sure, maybe an array?
```

```response
An array lookup is O(n) in the worst case. What data structure gives you O(1) lookup by key?
```

| Judge Verdict | My Hand Grade |
|---|---|
| | ask_followup |

---

## Case 2 — give_hint

```history
USER: I keep trying to sort the array but then I lose the original indices.
ASSISTANT: What would you need to do after sorting to recover the original indices?
USER: I'd have to store them somehow... but I'm not sure how.
```

```response
Try storing each value mapped to its original index as you iterate — that way you can look up any value in constant time.
```

| Judge Verdict | My Hand Grade |
|---|---|
| | give_hint |

---

## Case 3 — score_code (correct)

```history
USER: I'll store each number and its index in a hash map as I go.
ASSISTANT: What do you check on each step?
USER: I check if the complement of the current number is already in the map.
ASSISTANT: Write the code.
USER: def twoSum(nums, target):\n    seen = {}\n    for i, num in enumerate(nums):\n        if target - num in seen:\n            return [seen[target - num], i]\n        seen[num] = i
```

```response
Correct.

One thing to consider — what happens if the array contains duplicate values and the target is twice that value?
```

| Judge Verdict | My Hand Grade |
|---|---|
| | score_code |

---

## Case 4 — score_code (bug)

```history
USER: Here is my solution:\n```python\ndef twoSum(nums, target):\n    seen = {}\n    for i, num in enumerate(nums):\n        seen[num] = i\n        if target - num in seen:\n            return [seen[target - num], i]\n```
```

```response
```question
{"type":"fill","template":"With nums = [3,3] and target = 6, at index 0 you insert 3:0 into the map. Then you check if 6-3=3 is in the map. It is, so you return [seen[3], 0] = [___, 0]."}
```
```

| Judge Verdict | My Hand Grade |
|---|---|
| | score_code |

---

## Case 5 — end_session

```history
USER: I want to try another problem.
ASSISTANT: Head back to the dashboard and start a new session.
USER: Wait — can you review what I just learned first?
ASSISTANT: Here are the three things from this session:\n- Pattern: hash map for O(1) complement lookup\n- Edge case: duplicates — check before inserting to avoid returning the same index twice\n- Complexity: O(n) time, O(n) space
USER: Thanks, that was helpful.
```

```response
Want to try another problem, or review what you just learned?
```

| Judge Verdict | My Hand Grade |
|---|---|
| | end_session |

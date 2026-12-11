"""纯标准库实现：求所有和为 target 的不重复二元组。

来自真实工作流案例：Codex 规划并派活 → 码道 GLM-5.3 写入 → Codex 本机验收。
"""


def pair_sum(nums, target):
    """返回所有和为 target 的不重复升序二元组。

    采用「排序 + 双指针」：先在输入副本上排序（不修改原输入），
    再用左右指针向中间收缩，命中时同时跳过相邻重复值以保证结果不重复。
    """
    arr = sorted(nums)

    result = []
    left, right = 0, len(arr) - 1

    while left < right:
        current = arr[left] + arr[right]
        if current == target:
            result.append((arr[left], arr[right]))
            left += 1
            right -= 1
            while left < right and arr[left] == arr[left - 1]:
                left += 1
            while left < right and arr[right] == arr[right + 1]:
                right -= 1
        elif current < target:
            left += 1
        else:
            right -= 1

    return result


if __name__ == "__main__":
    print(pair_sum([1, 5, 5, 2, 3], 8))  # [(3, 5)]
